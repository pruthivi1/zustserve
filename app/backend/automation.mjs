import {randomUUID} from 'node:crypto';
import {searchBusinesses} from './finder/search.mjs';
import {research} from './finder/website.mjs';
import {canResearch} from './finder/actions.mjs';
import {insights} from './finder/insights.mjs';
import {phoneKey,validPhone} from './jobs.mjs';
import {prepareSequence} from './workflow.mjs';
import {coldBlocked,log} from './operations.mjs';
import {prepareReplies,salesQueue} from './assistant.mjs';

const clock=now=>new Date(now+19800000).toISOString().slice(0,16);
const norm=v=>String(v||'').toLowerCase().trim().replace(/\s+/g,' ');
function keys(row){
  return [row.osm&&'osm:'+row.osm,row.email&&'email:'+norm(row.email),
    validPhone(row.phone)&&'phone:'+phoneKey(row.phone),
    'company:'+norm(row.company)+'|'+norm(row.address||row.businessAddress)].filter(Boolean);
}
function excluded(s,r){
  const k=new Set(keys(r));
  return coldBlocked(s,r)||s.people.some(p=>keys(p).some(v=>k.has(v))||
    (p.blocked&&norm(p.company)===norm(r.company)))||
    s.automation.skipped.some(v=>k.has(v));
}
function compact(r){
  const {id,company,name,industry,address,email,phone,website,description,osm,insight}=r;
  return {id,company,name,industry,address,email,phone,website,description,osm,insight,decision:r.decision};
}
export function createAutomation({load,save,check,provider,person,draft,generate,env,search=searchBusinesses,visit=research,now=Date.now}){
  const busy=new Set();
  function command(s,b,user,id,pro){
    check(user.owner,'Only owners can operate automation.');
    const a=s.automation??={queue:[],history:[],skipped:[]};
    const day=clock(now()).slice(0,10);
    const number=(v,min,max)=>{const n=Number(v);check(Number.isInteger(n)&&n>=min&&n<=max,'Check automation limits.');return n;};
    if(b.action==='autoSave'){
      check(!a.work,'Finish or cancel the current run first.');
      const source=s.finderSearches?.find(x=>x.id===b.source);
      check(b.source==='list'?s.finder?.rows?.length:source&&!s.demo,'Choose a current list or saved search.');
      check(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time),'Use a valid India time.');
      const sites=number(b.sites,0,6),ai=number(b.ai,0,5);
      check(!sites||(!s.demo&&canResearch(env)),'Website checks are disabled.');
      check(!ai||(!s.demo&&provider(id).aiKey),'Connect an AI provider first.');
      check(typeof b.offer==='string'&&b.offer.trim()&&b.offer.length<=800,'Enter the offer for draft introductions.');
      if(a.config?.source!==b.source)a.cursor=0;
      a.config={source:b.source,time:b.time,sites,ai,limit:number(b.limit,1,10),minimum:number(b.minimum,0,100),offer:b.offer.trim()};
      a.enabled=false;
      a.status='Saved · paused';
    }else{
      check(a.config,'Save a schedule first.');
      if(b.action==='autoPause'){
        a.enabled=false;a.status='Paused';
        if(a.work)a.work.token=randomUUID();
      }else if(b.action==='autoCancel'){
        check(a.work,'No active run.');
        delete a.work;a.enabled=false;a.status='Cancelled';a.done=day;
      }else if(['autoEnable','autoRun'].includes(b.action)){
        check(!busy.has(id),'The previous operation is finishing. Try again shortly.');
        if(b.action==='autoRun')check(a.done!==day,'Today’s run is already complete.');
        a.enabled=true;a.status=a.work?'Resuming':'Scheduled';
        if(b.action==='autoRun')a.request=day;
      }else{
        const entry=a.queue.find(x=>x.id===b.id);
        check(entry,'This item is no longer pending.');
        if(b.action==='autoDiscard'){
          a.skipped=[...new Set([...a.skipped,...keys(entry)])].slice(-1200);
        }else{
          check(b.action==='autoAccept'&&!excluded(s,entry),'Duplicate, suppressed or unavailable business.');
          check(s.people.length<(pro?5000:100),'Prospect limit reached.');
          const p=person(entry.name||'Team',entry.email||'',entry.company,'');
          Object.assign(p,{phone:entry.phone,website:entry.website,industry:entry.industry,businessAddress:entry.address,
            source:'Automation',osm:entry.osm,buyerEvidence:entry.insight});
          s.people.unshift(p);
          if(p.email){
            check(typeof b.body==='string'&&b.body.trim()&&b.body.length<=3000,'Review the draft first.');
            const c={id:randomUUID(),name:'Introduction · '+p.company,offer:entry.offer,at:now(),paused:false};
            s.campaigns.unshift(c);
            s.mail.push(draft(p,c,1,b.body.trim(),entry.subject));
          }
        }
        a.queue=a.queue.filter(x=>x.id!==b.id);
      }
    }
    log(s,'Automation',b.action.slice(4),user.email);
  }
  async function run(id){
    if(busy.has(id))return;
    busy.add(id);
    let token;
    try{
      const stamp=clock(now()),day=stamp.slice(0,10);
      let s=load(id),a=s.automation;
      if(!a?.enabled||!a.config||a.done===day)return;
      const c=a.config;
      if(!a.work&&a.request!==day&&stamp.slice(11)<c.time)return;
      if(a.work&&a.work.day!==day){delete a.work;if(a.request!==day&&stamp.slice(11)<c.time){a.status='Scheduled';save(id,s);return;}}
      if(!a.work){
        a.work={day,token:randomUUID(),sites:0,ai:0,results:0,duplicates:0,failed:0,drafts:0,flags:0,index:0,attempts:0,attempted:[]};
        a.status='Running';save(id,s);
      }
      token=a.work.token;
      const refresh=()=>{
        s=load(id);a=s.automation;
        return a?.enabled&&a.work?.token===token&&clock(now()).startsWith(day);
      };
      if(!a.work.rows){
        check(a.work.attempts<3,'Daily search attempts exhausted');
        a.work.attempts++;save(id,s);
        let rows;
        if(c.source==='list')rows=s.finder?.rows;
        else{
          const params=s.finderSearches?.find(x=>x.id===c.source)?.params;
          check(params&&!s.demo,'Search unavailable');
          rows=(await search({...params,category:params.tag||params.category},env,check)).rows;
        }
        if(!refresh())return;
        check(rows?.length,'No results');
        const start=(a.cursor||0)%rows.length;
        a.work.rows=[...rows.slice(start),...rows.slice(0,start)].map(r=>({...compact(r),insight:r.insight||insights(r,s.buyerProfile)}));
        save(id,s);
      }
      const duplicate=r=>excluded(s,r)||a.queue.some(p=>keys(p).some(k=>keys(r).includes(k)));
      while(a.work.index<a.work.rows.length&&a.work.results<c.limit&&a.queue.length<50){
        const r=a.work.rows[a.work.index];
        if(duplicate(r)||r.decision==='Pass'){a.work.duplicates++;a.work.index++;continue;}
        if(r.website&&a.work.sites<c.sites&&!s.demo&&canResearch(env)&&!r.visited){
          r.visited=true;a.work.sites++;
          a.cursor=((a.work.start??=a.cursor||0)+a.work.index+1)%a.work.rows.length;
          save(id,s);
          const info=await visit({...r,emails:r.email?[r.email]:[]});
          if(!refresh())return;
          if(!info.pages)a.work.failed++;
          else {
            const fresh=insights({...r,...info},s.buyerProfile);
            Object.assign(r,compact({...r,...info,insight:fresh.score>=r.insight.score?fresh:r.insight}));
          }
        }
        a.work.index++;
        if(duplicate(r)){a.work.duplicates++;continue;}
        if(r.insight.score<c.minimum||(!r.email&&!validPhone(r.phone)))continue;
        const intro=prepareSequence({...r,name:r.name||'there'},c.offer)[0];
        a.queue.push({...r,id:randomUUID(),day,offer:c.offer,subject:intro.subject,body:r.email?intro.body:''});
        a.work.results++;
        save(id,s);
      }
      if(c.ai&&!s.demo&&provider(id).aiKey){
        const requests=salesQueue(s).filter(x=>!x.review&&!x.ai&&!a.work.attempted.includes(x.id));
        for(const item of requests){
          if(a.work.ai>=c.ai)break;
          a.work.ai++;a.work.attempted.push(item.id);save(id,s);
          const revision=s.rev;
          const counts=await prepareReplies(s,[item.id],data=>generate(provider(id),data),check);
          const prepared=s.mail.find(m=>m.id===item.id).assist;
          if(!refresh())return;
          if(revision===s.rev&&prepared){
            s.mail.find(m=>m.id===item.id).assist=prepared;
            a.work.drafts+=counts.prepared;a.work.flags+=counts.flagged;
          }else a.work.failed++;
          save(id,s);
        }
      }
      const {rows,token:omit,attempted,...report}=a.work;
      a.done=day;a.status=a.queue.length>=50?'Queue full · review pending items':'Complete';
      a.history=[{...report,found:rows.length,at:now()},...a.history].slice(0,14);
      delete a.work;
      log(s,'Automation completed',report.results+' businesses · '+report.drafts+' AI drafts');
      save(id,s);
    }catch{
      const s=load(id),a=s.automation;
      if(token&&a?.enabled&&a.work?.token===token){
        a.enabled=false;a.status='Stopped · check the source and retry or cancel';
        log(s,'Automation stopped',a.status);save(id,s);
      }
    }finally{busy.delete(id);}
  }
  return {command,run};
}
