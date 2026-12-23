export async function events(req, db) {
  if (req.method !== 'POST') return new Response(null,{status:405});
  const data = await req.json().catch(()=>null);
  if (!data || !/^[a-z][a-z0-9_]{1,39}$/.test(data.name) || typeof data.name !== 'string' || ['purchase','refund','trial_task'].includes(data.name) || !['/','/pricing/','/contact/','/terms/','/privacy/','/ai-anime-video-generator-free/'].includes(data.path)) return new Response(null,{status:400});
  const now = Date.now(), minute = Math.floor(now/60000);
  const source = req.headers.get('CF-Connecting-IP') || 'unknown';
  const visitor = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(minute+':'+source))), x=>x.toString(16).padStart(2,'0')).join('');
  const counter = await db.prepare('INSERT INTO event_limits VALUES(?,?,1) ON CONFLICT(visitor) DO UPDATE SET hits=hits+1 RETURNING hits').bind(visitor,minute).first();
  if(counter.hits>120) return new Response(null,{status:429});
  const id = 'evt_'+Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join('');
  const props = {...(data.props?.tool === 'compress-video' ? {tool:'compress-video'} : {}), ...(data.name==='page_view' && data.props?.entrance===true ? {entrance:true} : {})};
  await db.batch([db.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)').bind(id,data.name,data.path,JSON.stringify(props),new Date(now).toISOString(),''),db.prepare('DELETE FROM shipsite_events WHERE occurred_at < ?').bind(new Date(now-90*86400000).toISOString()),db.prepare('DELETE FROM event_limits WHERE minute < ?').bind(minute)]);
  return new Response(null,{status:204});
}
