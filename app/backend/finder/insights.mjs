import {randomUUID} from 'node:crypto';
export function preferences(s,b,check){
  const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
  if(b.action==='leadProfile'){
    const markets=clean(b.markets,240),signals=clean(b.signals,240),rate=clean(b.rate,12);
    check(terms(markets).length,'Enter a target industry or product.');
    check(!rate||/^\d{1,5}(\.\d{1,6})?$/.test(rate),'Use a USD estimate per business.');
    s.buyerProfile={markets,signals,rate};
    return 'Buyer profile saved';
  }
  const saved=s.finderSearches??=[];
  if(b.action==='leadForgetSearch'){
    check(saved.some(x=>x.id===b.id),'Search no longer available.');
    s.finderSearches=saved.filter(x=>x.id!==b.id);
    return 'Saved search removed';
  }
  const city=clean(b.city,100),category=clean(b.category,75),tag=clean(b.tag,75);
  check(city&&category&&(category!=='Custom tag'||tag),'Enter a location and business type first.');
  check(['1','3','5','10','20'].includes(b.radius)&&['10','25','50','100'].includes(b.count),'Check radius and result count.');
  const params={city,category,tag:category==='Custom tag'?tag:'',radius:b.radius,count:b.count};
  if (b.order === 'contacts' || b.order === 'distance') params.order = b.order;
  check(!saved.some(x=>JSON.stringify(x.params)===JSON.stringify(params)),'Search already saved.');
  check(saved.length<12,'Remove a saved search first. The limit is 12.');
  saved.unshift({id:randomUUID(),params});
  return 'Search saved';
}
const indicators=[
  ['Expansion',/\b(?:new (?:factory|plant|facility|production line)|expanding (?:our )?(?:operations|capacity|production)|capacity expansion)\b/i],
  ['Procurement',/\b(?:request for quotation|rfq|seeking suppliers|vendor registration|inviting tenders)\b/i],
  ['Hiring',/\b(?:we are hiring|now hiring|job openings|hiring (?:cnc|machine|production))\b/i]
];
const role='(Managing Director|Procurement Manager|Purchase Manager|Purchasing Manager|Plant Head|Plant Manager|Operations Manager|Founder|Owner|CEO|Director)';
const name="([A-Z][\\p{L}'’-]{1,35} [A-Z][\\p{L}'’-]{1,35})";
const sep='\\s*[:,|–—-]\\s*';
const before=new RegExp('\\b'+role+sep+name,'gu');
const after=new RegExp('\\b'+name+sep+role+'\\b','gu');
const terms=v=>[...new Set((v||'').split(',').map(x=>x.trim().toLowerCase()).filter(x=>x.length>=2))].slice(0,12);
function match(text,term){
  const escaped=term.replace(/[^\p{L}\p{N} ]/gu,c=>'\\u{'+c.codePointAt(0).toString(16)+'}');
  return text.search(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','iu'));
}
export function insights(row,profile={}){
  const sources=[...(row.pages||[]),...(row.researchNote?[row.researchNote]:[]),
    {source:'Business record',text:[row.industry,row.description].filter(Boolean).join('. ')}];
  const reasons=[],people=[];
  const add=(label,points,src,i)=>reasons.push({label,points,source:src.source,at:src.at,index:i,excerpt:src.text.slice(Math.max(0,i-55),i+110)});
  const rules=[...indicators,...terms(profile.signals).map(t=>[t,t])];
  for(const src of sources){
    if(!reasons.some(x=>x.points===40))for(const t of terms(profile.markets)){
      const i=match(src.text,t);
      if(i>=0){add('Target · '+t,40,src,i);break;}
    }
    for(const [label,rule] of rules){
      if(reasons.filter(x=>x.points===20).length>=2||reasons.some(x=>x.label.toLowerCase()===label.toLowerCase()))continue;
      const i=typeof rule==='string'?match(src.text,rule):src.text.search(rule);
      if(i<0||/\b(no|not|without|never|cancelled)\b/i.test(src.text.slice(Math.max(0,i-25),i)))continue;
      if(reasons.some(x=>x.points===20&&x.source===src.source&&Math.abs(x.index-i)<10))continue;
      add(label,20,src,i);
    }
    for(const pattern of [before,after])for(const m of src.text.matchAll(pattern)){
      const [person,title]=pattern===before?[m[2],m[1]]:[m[1],m[2]];
      if(people.length>=3||people.some(x=>x.name===person)||/\b(Team|Contact|Office|About|Services|Company|Director|Manager|Limited|Private|Support|Email)\b/i.test(person))continue;
      people.push({name:person,title,source:src.source,at:src.at,excerpt:m[0]});
    }
  }
  const groups=new Map();
  for(const email of new Set(row.pages?.flatMap(p=>p.emails)||[])){
    const m=/^[a-z]{2,}([._-])[a-z]{2,}@(.+)$/i.exec(email);
    if(!m||/^(info|sales|help|contact|customer|support|office)[._-]/i.test(email))continue;
    const key='word'+m[1]+'word@'+m[2];
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(email);
  }
  const pattern=[...groups].find(([,examples])=>examples.length>=2);
  return {score:reasons.reduce((v,x)=>v+x.points,0)+(people.length?20:0),reasons,people,
    pattern:pattern?{format:pattern[0],examples:pattern[1].slice(0,2)}:null};
}
