import {salesQueue,validQuestion,playDefaults} from './assistant.mjs';
import {randomUUID} from 'node:crypto';

export function connector({db,one,run,hash,token,load,save,limit,check,log,clientAddress}){
  db.exec("CREATE TABLE IF NOT EXISTS connector_activity(seq INTEGER PRIMARY KEY,space TEXT REFERENCES spaces(id) ON DELETE CASCADE,at INTEGER,event TEXT)");
  function record(space,event){
    run('INSERT INTO connector_activity(space,at,event) VALUES(?,?,?)',space,Date.now(),event);
    run('DELETE FROM connector_activity WHERE space=? AND seq NOT IN (SELECT seq FROM connector_activity WHERE space=? ORDER BY seq DESC LIMIT 50)',space,space);
  }
  function view(s,user){
    const owner=user.owner&&!s.demo;
    return {
      connector:undefined,playDefaults:owner?playDefaults:undefined,
      access:owner&&s.connector?{mode:s.connector.mode,expires:s.connector.expires}:null,
      connectorActivity:owner?db.prepare('SELECT at,event FROM connector_activity WHERE space=? ORDER BY seq DESC LIMIT 50').all(user.space):undefined,
      mentions:(s.mentions||[]).filter(m=>m.to===user.email||m.from===user.email)
    };
  }
  function command(s,user,b){
    const id=user.space;
    check(!s.demo);
    if(b.action==='mention'){
      check(b.to!==user.email&&one('SELECT email FROM users WHERE space=? AND email=?',id,b.to||''),'Choose a teammate.');
      check(s.mail.some(m=>m.status==='Received'&&m.pid===b.id)&&s.people.some(p=>p.id===b.id),'Choose an Inbox conversation.');
      check(typeof b.note==='string'&&b.note.trim()&&b.note.length<=300,'Enter a short handoff note.');
      const mentions=s.mentions??=[];
      check(mentions.length<500,'Complete older mentions first.');
      mentions.unshift({id:randomUUID(),pid:b.id,to:b.to,from:user.email,note:b.note.trim(),at:Date.now()});
      return {message:'Mention added to teammate’s Inbox'};
    }
    if(b.action==='mentionDone'){
      check(s.mentions?.some(m=>m.id===b.id&&m.to===user.email),'Only the recipient can complete this mention.');
      s.mentions=s.mentions.filter(m=>m.id!==b.id);
      return {message:'Mention completed'};
    }
    check(user.owner,'Workspace owner required');
    if(b.action==='savePlay'){
      check(typeof b.label==='string'&&Object.hasOwn(playDefaults,b.label)&&typeof b.next==='string'&&b.next.length<=180,'Check playbook details.');
      (s.plays??={})[b.label]=b.next.trim();
      log(s,'Sales playbook updated',b.label,user.email);
      return {message:'Playbook saved'};
    }
    if(b.action==='connectorRevoke'){
      delete s.connector;
      log(s,'Assistant access revoked','',user.email);
      return {message:'Assistant disconnected'};
    }
    check(b.action==='connectorIssue'&&['summary','suggest'].includes(b.mode));
    const key='rd_'+token();
    s.connector={digest:hash(key),mode:b.mode,expires:Date.now()+30*86400000};
    log(s,'Assistant key issued',b.mode,user.email);
    return {connectorKey:key};
  }
  async function handle(req,json){
    if(req.method!=='POST'||req.headers.origin||req.headers['content-type']!=='application/json')return json({error:'Server client required'},400);
    limit('connector:'+clientAddress(req),60);
    const key=/^Bearer (rd_[a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1];
    if(!key)return json({error:'Invalid key'},401);
    let raw='';
    req.setEncoding('utf8');
    for await(const c of req){
      raw+=c;
      if(raw.length>4096)return json({error:'Request too large'},413);
    }
    // Resolve the current grant after all I/O so a revoked key cannot finish a pending write.
    const id=one("SELECT id FROM spaces WHERE json_extract(data,'$.connector.digest')=?",hash(key))?.id;
    const s=id&&load(id);
    if(!s||s.demo||s.connector.expires<=Date.now())return json({error:'Access expired or revoked'},401);
    let b;
    try{b=JSON.parse(raw);}catch{}
    const deny=()=>{record(id,'Request refused');return json({error:'Operation unavailable'},403);};
    if(!b||typeof b!=='object'||Array.isArray(b))return deny();
    const queue=salesQueue(s);
    if(b.tool==='summary'&&Object.keys(b).length===1){
      record(id,'Read queue summary');
      const categories={};
      for(const item of queue)categories[item.label]=(categories[item.label]||0)+1;
      return json({total:queue.length,categories,waitingOver24h:queue.filter(x=>Date.now()-x.at>=86400000).length,
        humanReview:queue.filter(x=>x.review).length,
        requests:queue.filter(x=>!x.review&&!x.ai).slice(0,25).map(x=>({reference:x.id,category:x.label})),
        suggestionsAllowed:s.connector.mode==='suggest'});
    }
    if(s.connector.mode!=='suggest'||b.tool!=='suggest'||Object.keys(b).length!==3||
       !validQuestion(b.question)||!queue.some(x=>x.id===b.reference&&!x.review&&!x.ai))return deny();
    const message=s.mail.find(m=>m.id===b.reference);
    message.assist={question:b.question,external:true};
    log(s,'Assistant suggestion received','Awaiting human review','Connector');
    save(id,s);
    record(id,'Suggested a question');
    return json({status:'Awaiting human review'});
  }
  return {command,handle,view};
}
