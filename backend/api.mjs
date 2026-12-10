import {events} from './events.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':'600'}:{})}});
const err=(status,error)=>json({error},status);
export async function api(request,env,path){
 const origin=request.headers.get('Origin');if(origin&&origin!==new URL(request.url).origin)return err(403,'invalid_origin');
 if(path==='/api/_site/events')return events(request,env.DB);
 if(path==='/api/auth/config')return json({sign_in_ready:false});
 if(path==='/api/auth/me')return json({user:null,pro:false,payments_connected:false});
 if(path==='/api/auth/logout'&&request.method==='POST')return json({ok:true});
 if(path.startsWith('/api/auth/google/'))return err(503,'google_not_connected');
 if(path==='/api/pay/status')return json({keysBound:false,mode:env.SHIPSITE_ENVIRONMENT==='production'?'live':'test'});
 if(path.startsWith('/api/pay/'))return err(503,'payments_not_connected');
 if(path.startsWith('/api/pro/'))return err(401,'unauthenticated');
 if(path!=='/api/_site/contact')return err(404,'not_found');if(request.method!=='POST')return err(405,'method_not_allowed');
 if(!request.headers.get('content-type')?.startsWith('application/json'))return err(415,'unsupported_media_type');
 if(Number(request.headers.get('content-length'))>20480)return err(413,'too_large');const raw=await request.arrayBuffer();if(raw.byteLength>20480)return err(413,'too_large');let data;try{data=JSON.parse(new TextDecoder().decode(raw))}catch{return err(400,'invalid_contact')}
 const email=data?.email?.trim?.(),message=data?.message?.trim?.();if(!email||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!message||message.length>4000||Object.keys(data).some(k=>!['email','message'].includes(k)))return err(400,'invalid_contact');
 try{const source=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(request.headers.get('CF-Connecting-IP')||'local')))).join(':');const now=Date.now();const stmt=s=>env.DB.prepare(s);const result=await env.DB.batch([stmt('DELETE FROM contact_throttle WHERE at<?').bind(now-86400000),stmt('INSERT INTO contact_throttle SELECT ?,? WHERE (SELECT COUNT(*) FROM contact_throttle WHERE source=? AND at>?)<3 AND (SELECT COUNT(*) FROM contact_throttle WHERE source=?)<10').bind(source,now,source,now-600000,source),stmt('INSERT INTO shipsite_contact_messages(id,email,message) SELECT ?,?,? WHERE changes()=1').bind(crypto.randomUUID(),email,message)]);return result[2].meta.changes?json({ok:true},201):err(429,'rate_limited')}catch{return err(503,'store_unavailable')}
}
