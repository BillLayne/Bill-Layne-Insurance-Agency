// Cloudflare Pages Function. Bind only a dedicated Storm Shield D1 database.
// No customer systems, external requests, contact details, individual stats or owner endpoint.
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
const counties=[
  'Alamance','Alexander','Alleghany','Anson','Ashe','Avery','Beaufort','Bertie','Bladen','Brunswick',
  'Buncombe','Burke','Cabarrus','Caldwell','Camden','Carteret','Caswell','Catawba','Chatham','Cherokee',
  'Chowan','Clay','Cleveland','Columbus','Craven','Cumberland','Currituck','Dare','Davidson','Davie',
  'Duplin','Durham','Edgecombe','Forsyth','Franklin','Gaston','Gates','Graham','Granville','Greene',
  'Guilford','Halifax','Harnett','Haywood','Henderson','Hertford','Hoke','Hyde','Iredell','Jackson',
  'Johnston','Jones','Lee','Lenoir','Lincoln','Macon','Madison','Martin','McDowell','Mecklenburg',
  'Mitchell','Montgomery','Moore','Nash','New Hanover','Northampton','Onslow','Orange','Pamlico','Pasquotank',
  'Pender','Perquimans','Person','Pitt','Polk','Randolph','Richmond','Robeson','Rockingham','Rowan',
  'Rutherford','Sampson','Scotland','Stanly','Stokes','Surry','Swain','Transylvania','Tyrrell','Union',
  'Vance','Wake','Warren','Washington','Watauga','Wayne','Wilkes','Wilson','Yadkin','Yancey'
    ];
// Only ASCII letters. Reject contacts, brand impersonation, profanity and common
// variants, including punctuation-separated attempts (blocked by the alphabet).
function validTag(tag){
  if(typeof tag!=='string' || !/^[a-zA-Z]{1,10}$/.test(tag))return false;
  const blocked=/F[UVA](?:C+K?|Q|K)|PHUQ|PH[UVA]C?K|FCK|SH[IY]T|B[IY]T?CH|BTCH|C[UVA]NT|D[IY]CK|COCK|P[U]SS[YI]|T[IW]AT|WANK|SLUT|WHORE|PORN|SEX|XXX|NUDE|NAKED|DILDO|PENIS|VAGINA|BOOB|TITS|CUM|ANAL|RAPE|RAPIST|AS+HOLE|^AS+H[O0]L$|^AS+ES$|DUMBASS|BADASS|BASTARD|PISS|TURD|N[IY]G+(?!H)|FAG|DYKE|CHINK|SPIC|K[IY]KE|HOMO|RETARD|RACIST|CRAP|WTF|STFU|M[O]FO|S[U]CK|S[H]T$|D[IY]K$|NAZI|HITLER|KKK|KYS|SUICIDE|KILL|MURDER|DAMN|PEDO|PERV|PUTA|PUTO|MIERDA|CULERO|ADMIN|MODERATOR|OFFICIAL|STAFF|BIL+A[IY]NE|^BLI$|^AS{2,}$|^HEL{2,}$|^ARSE$|^GODDAM|^DEEZ|^PRICK$|^HOE$/;
  const upper=tag.toUpperCase();
  return !blocked.test(upper) && !blocked.test(upper.replace(/(.)\1+/g,'$1')) &&
    !blocked.test(upper.replace(/(.)\1{2,}/g,'$1$1'));
}
function identity(row){
  return {name:validTag(row.nickname)?row.nickname:alias(row.browser),
    county:counties.includes(row.county)?row.county:''};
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
  if(action==='read' && (fields() || (fields('run') && validId(run)))){
    const top=async weekly=>{
      // Highest score per browser. Ties go to the earliest opt-in.
      const query='SELECT e.browser,e.run,e.points,e.nickname,e.county FROM ss_entry e WHERE '+(weekly?'e.week=? AND ':'')+
        'NOT EXISTS(SELECT 1 FROM ss_entry x WHERE x.browser=e.browser AND '+(weekly?'x.week=e.week AND ':'')+
        '(x.points>e.points OR (x.points=e.points AND x.seq<e.seq))) ORDER BY e.points DESC,e.seq LIMIT 10';
      const rows=(await (weekly?sql(query,monday):db.prepare(query)).all()).results;
      return rows.map(r=>({...identity(r),points:r.points,mine:r.browser===who,current:r.browser===who && r.run===run}));
    };
    const [weekly,all]=await Promise.all([top(true),top(false)]);
    const own=run && cookie ? await sql('SELECT browser,nickname,county,points FROM ss_entry WHERE run=? AND browser=?',run,who).first() : null;
    return reply(200,{name:alias(who),week:monday,weekly,all,counties,entry:own?{...identity(own),points:own.points}:null},cookie?null:uid);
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
  }else if(action==='list' && (fields('run') || fields('run','nickname','county'))){
    const {nickname='',county=''}=d;
    if(nickname!=='' && !validTag(nickname))return reply(422,{field:'nickname'});
    if(county!=='' && !counties.includes(county))return reply(422,{field:'county'});
    // Only a completed run can rank. Never accept a new score at opt-in.
    // These limit implausible jumps for a casual game, not competitive anti-cheat.
    statement=sql('INSERT OR IGNORE INTO ss_entry(run,browser,week,points,entered,nickname,county) SELECT run,browser,week,points,?,?,? FROM ss_run'+live+
      " AND points>0 AND finished-started>=1500 AND points<=((finished-started)/1000.0*2500+120000*(stage-1)+6000*replay) AND (result!='won' OR finished-started>=15000)",
      now,nickname.toUpperCase()||null,county||null,...args);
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
