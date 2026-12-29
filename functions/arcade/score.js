// Cloudflare Pages Function. Bind only a dedicated Storm Shield D1 database.
// No customer systems, external requests, player text, individual stats or owner endpoint.
const origin='https://www.billlayneinsurance.com';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const taps=['card','download','copy','website','call','text'];
const validId=value=>typeof value==='string' && /^[0-9a-f]{32}$/.test(value);
const reply=(status=200,data={},cookie)=>Response.json(data,{status,headers:cookie?
  {...headers,'Set-Cookie':'__Secure-ssc='+cookie+'; Path=/arcade/; Max-Age=2592000; SameSite=Strict; Secure; HttpOnly'}:headers});
function week(now){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
  const date=Object.fromEntries(parts.map(p=>[p.type,+p.value]));
  const d=new Date(Date.UTC(date.year,date.month-1,date.day));
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}
function alias(hash){
  const a='Blue Ridge River Storm Pine Jet Moon Iron Swift Gold Sky Neon Ruby'.split(' ');
  const b='Fox Hawk Lynx Bear Wolf Owl Elk Otter Finch Falcon Hare'.split(' ');
  return a[parseInt(hash.slice(0,4),16)%a.length]+' '+b[parseInt(hash.slice(4,8),16)%b.length]+' '+hash.slice(8,13).toUpperCase();
}
async function digest(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
async function handle({request:req,env}){
  const url=new URL(req.url);
  if(url.origin!==origin || url.pathname!=='/arcade/score' || url.search || req.method!=='POST' ||
     req.headers.get('Origin')!==origin || (req.headers.get('Sec-Fetch-Site')||'same-origin')!=='same-origin' ||
     req.headers.get('Content-Type')!=='application/json')return reply(403);
  const size=Number(req.headers.get('Content-Length'));
  if(!(size>0 && size<=512))return reply(413);
  let d;
  try{ d=await req.json(); }catch{return reply(400);}
  if(!d || typeof d!=='object'||Array.isArray(d))return reply(400);
  const {action,run}=d;
  const fields=(...keys)=>Object.keys(d).length===keys.length+1 && keys.every(k=>Object.hasOwn(d,k));
  const db=env.STORM_DB;
  if(!db)return reply(503);
  const sql=(q,...args)=>db.prepare(q).bind(...args);
  const cookie=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Secure-ssc=([0-9a-f]{32})(?:;|$)/)?.[1];
  const uid=cookie||crypto.randomUUID().replaceAll('-','');
  const who=await digest(uid),now=Date.now(),monday=week(now);
  if(action==='read' && fields()){
    const top=async weekly=>{
      // Highest score per browser. Ties go to the earliest opt-in.
      const query='SELECT e.browser,e.points FROM ss_entry e WHERE '+(weekly?'e.week=? AND ':'')+
        'NOT EXISTS(SELECT 1 FROM ss_entry x WHERE x.browser=e.browser AND '+(weekly?'x.week=e.week AND ':'')+
        '(x.points>e.points OR (x.points=e.points AND x.seq<e.seq))) ORDER BY e.points DESC,e.seq LIMIT 10';
      const rows=(await (weekly?sql(query,monday):db.prepare(query)).all()).results;
      return rows.map(r=>({name:alias(r.browser),points:r.points,mine:r.browser===who}));
    };
    const [weekly,all]=await Promise.all([top(true),top(false)]);
    return reply(200,{name:alias(who),week:monday,weekly,all},cookie?null:uid);
  }
  if(!validId(run))return reply(400);
  if(action==='start' && fields('run','stage','mode','replay') && typeof d.replay==='boolean' &&
    [1,2,3].includes(d.stage) && ['story','endless'].includes(d.mode) && (d.mode!=='endless'||d.stage===1)){
    const entry=await sql('INSERT OR IGNORE INTO ss_run (run,browser,started,replay,stage,mode) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM ss_run WHERE browser=? AND started>?)<10',
      run,who,now,+d.replay,d.stage,d.mode,who,now-60000).run();
    if(!entry.meta.changes)return reply(429);
    return reply(200,{},uid);
  }
  if(!cookie)return reply(403);
  let statement;
  const live=' WHERE run=? AND browser=? AND started>=?';
  const args=[run,who,now-7200000];
  if(action==='next' && fields('run','stage') && [2,3].includes(d.stage)){
    statement=sql('UPDATE ss_run SET stage=stage+1'+live+' AND stage=? AND finished IS NULL',...args,d.stage-1);
  }else if(['over','won'].includes(action) && fields('run','points') && Number.isSafeInteger(d.points) && d.points>=0 && d.points<=99999999){
    statement=sql('UPDATE ss_run SET finished=?,result=?,points=?,week=?'+live+
      " AND finished IS NULL AND (?='over' OR (mode='story' AND stage=3))",now,action,d.points,monday,...args,action);
  }else if(action==='list' && fields('run')){
    // Only a completed run can rank. Never accept a new score at opt-in.
    // These limit implausible jumps for a casual game, not competitive anti-cheat.
    statement=sql('INSERT OR IGNORE INTO ss_entry(run,browser,week,points,entered) SELECT run,browser,week,points,? FROM ss_run'+live+
      " AND points>0 AND finished-started>=1500 AND points<=((finished-started)/1000.0*2500+120000*(stage-1)+6000*replay) AND (result!='won' OR finished-started>=15000)",
      now,...args);
    const result=await statement.run();
    if(result.meta.changes)return reply();
    return reply(await sql('SELECT 1 FROM ss_entry WHERE run=? AND browser=?',run,who).first()?200:409);
  }else if(taps.includes(action) && fields('run','event') && validId(d.event)){
    // Count at most once per run for each button. Identifiers are from the allowlist.
    statement=sql('UPDATE ss_run SET '+action+'=1'+live,...args);
  }else return reply(400);
  const result=await statement.run();
  return reply(result.meta.changes?200:409);
}
export async function onRequest(context){
  try{return await handle(context);}catch{return reply(503);}
}
