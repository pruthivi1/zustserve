import {createInterface} from 'node:readline';

const base=new URL((process.env.ZUSTSERVE_ORIGIN || process.env.RELAYDESK_ORIGIN));
if(base.origin!==(process.env.ZUSTSERVE_ORIGIN || process.env.RELAYDESK_ORIGIN)||
  !(base.protocol==='https:'||(base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))))throw Error('Use a trusted HTTPS origin or local Zustserve origin');
const key=process.env.ZUSTSERVE_KEY || process.env.RELAYDESK_KEY;
if(!/^rd_[0-9a-f]{64}$/.test(key||''))throw Error('Set ZUSTSERVE_KEY');
const tools=[
  {name:'zustserve_summary',description:'Count pending Inbox requests and show up to 25 routine request categories and anonymous references.',
   inputSchema:{type:'object',properties:{},additionalProperties:false}},
  {name:'zustserve_suggest',description:'Suggest one short clarifying question for human review if allowed. End with a question mark. Avoid figures, promises, prices, links and contact details.',
   inputSchema:{type:'object',properties:{reference:{type:'string'},question:{type:'string',maxLength:221}},required:['reference','question'],additionalProperties:false}}
];
const output=value=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...value})+'\n');
const content=(text,isError=false)=>({content:[{type:'text',text}],isError});
async function call(params){
  const tool=tools.find(t=>t.name===params?.name);
  if(!tool)return content('Unknown tool',true);
  const args=params.arguments??{};
  if(typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!Object.hasOwn(tool.inputSchema.properties,k)))return content('Invalid arguments',true);
  const body=tool===tools[0]?{tool:'summary'}:{tool:'suggest',reference:args.reference,question:args.question};
  try{
    const r=await fetch(new URL('/connector',base),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok)return content('Zustserve refused the request (HTTP '+r.status+'). Check access and refresh the summary.',true);
    return content(JSON.stringify(await r.json()));
  }catch{return content('Zustserve unavailable',true);}
}
let ready=false;
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let msg;
  try{msg=JSON.parse(line);}catch{output({id:null,error:{code:-32700,message:'Parse error'}});continue;}
  if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string'){output({id:null,error:{code:-32600,message:'Invalid request'}});continue;}
  if(msg.id===undefined)continue;
  const {id,method,params}=msg;
  if(method==='initialize'){
    ready=true;
    output({id,result:{protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'zustserve',version:'1.0.0'}}});
  }else if(method==='ping')output({id,result:{}});
  else if(ready&&method==='tools/list')output({id,result:{tools}});
  else if(ready&&method==='tools/call')output({id,result:await call(params)});
  else output({id,error:{code:-32601,message:'Method unavailable'}});
}
