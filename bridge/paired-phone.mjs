import {randomUUID,timingSafeEqual} from 'node:crypto'
const appIds=new Set(['chrome','youtube','calculator','settings'])
export function pairAction(action,value){
 if(action==='open_app'&&appIds.has(value))return {action,value};
 if(action==='open_url'&&typeof value==='string'&&value.length<=1800){
  const u=new URL(value);
  if(u.protocol==='https:'&&!u.username&&!u.password&&!(u.port&&u.port!=='443')&&!/^(localhost|[\d.]+|\[.*\])$/i.test(u.hostname)&&!/\.(local|internal|ts\.net)$/i.test(u.hostname))return {action,value:u.href};
 }
 throw new Error('Choose Chrome, YouTube, Calculator, Settings, or a public HTTPS link.');
}
export function verifyPhoneRequest(req,login,token){
 if(typeof login!=='string'||!login||typeof token!=='string'||token.length<40)return false;
 if(req.headers['tailscale-user-login']!==login)return false;
 const auth=req.headers.authorization;
 if(typeof auth!=='string'||auth.length>200)return false;
 const a=Buffer.from(auth),b=Buffer.from('Bearer '+token);
 return a.length===b.length&&timingSafeEqual(a,b);
}
const reply=(res,status,body)=>{
 const json=JSON.stringify(body);res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(json);
};
export function createPhonePair({token,login,now=()=>Date.now()}={}){
 const jobs=new Map();let seen=0;
 const prune=()=>{for(const [id,j]of jobs)if(j.expires<=now()){jobs.delete(id);j.resolve({ok:false,message:'The phone did not confirm before this command expired.'});}};
 const status=()=>Boolean(seen&&now()-seen<12500);
 const enqueue=async(action,value)=>{
  const picked=pairAction(action,value);prune();if(!status())throw new Error('Open Jarvis Companion on your unlocked phone first.');
  if(jobs.size)throw new Error('One phone command is already in progress.');
  return new Promise(resolve=>{
    const id=randomUUID(),job={id,...picked,expires:now()+15000,resolve,leased:false};jobs.set(id,job);
    const t=setTimeout(()=>{if(jobs.delete(id))resolve({ok:false,message:'No completion from the phone. Nothing was retried.'});},15000);t.unref?.();
  });
 };
 async function handle(req,res){
  if(!verifyPhoneRequest(req,login,token))return reply(res,403,{error:'Pairing rejected'});
  prune();seen=now();
  if(req.method==='GET'&&req.url==='/jarvis-device/next'){
   const job=[...jobs.values()].find(j=>!j.leased);if(job)job.leased=true;
   return reply(res,200,{job:job?{id:job.id,action:job.action,value:job.value}:null});
  }
  if(req.method==='POST'&&req.url==='/jarvis-device/result'){
   let body='';for await(const x of req){body+=x;if(body.length>4096)return reply(res,413,{error:'Request too large'});}
   let j;try{j=JSON.parse(body);}catch{return reply(res,400,{error:'Invalid result'});}
   const job=jobs.get(j.id);
   if(typeof j.ok!=='boolean'||!job||!job.leased)return reply(res,409,{error:'Unknown or expired command'});
   jobs.delete(j.id);job.resolve({ok:j.ok,message:j.ok?'Android confirmed '+job.action+'.':'Android declined or could not complete the action.'});
   return reply(res,200,{ok:true});
  }
  return reply(res,404,{error:'Not found'});
 }
 return {enqueue,handle,status};
}
