const panel = document.querySelector('#scores');
const fmt = n => n.toLocaleString('en-US');
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const art = new Image();
art.src = 'img/challenge.png';
let active, result, pending = Promise.resolve(), revision = 0, span = 'weekly';
const action = (key,label,css='') => '<button class="'+css+'" data-sc="'+key+'">'+label+'</button>';
const msg = text => { const el=panel.querySelector('[role=status]'); if (el) el.textContent=text; };
async function post(data) {
  const res = await fetch('./score',{method:'POST',headers:{'Content-Type':'application/json'},
    body: JSON.stringify(data),keepalive:true,signal:AbortSignal.timeout(6500)});
  if (!res.ok) throw Object.assign(Error('Scoring unavailable'),{status:res.status});
  return res.json();
}
function record(data,run=active,critical=true) {
  if (!run) return Promise.resolve(false);
  const job = pending.then(() => post({...data,run:run.id})).then(()=>true,()=>{
    if (critical) run.failed=true;
    return false;
  });
  pending = job;
  return job;
}
function tap(action) { return record({action,event:id()},active,false); }
export function reset() {revision++;active=null;result=null;}
export function advance(stage) { if (active && !result) record({action:'next',stage}); }
export function begin(kind,mode,stage) {
  revision++;result=null;
  if (kind==='next' && active) record({action:'next',stage});
  else {
    active={id:id(),failed:false};
    record({action:'start',stage,mode,replay:kind==='retry'});
  }
}
export function finish(score,kind) {
  if (!active || result) return;
  result={points:Math.round(score),final:kind!=='checkpoint',listed:false};
  if (result.final) record({action:kind,points:result.points});
}
function frame(title,content,label='Storm Shield Carolina',focus='close') {
  panel.innerHTML='<header><div><small>'+label+'</small><h2>'+title+'</h2></div>'+
    '<button aria-label="Close" data-sc="close">&#215;</button></header>'+
    content+'<div role="status" aria-live="polite"></div>';
  if (!panel.open) panel.showModal();
  panel.scrollTop=0;
  (panel.querySelector('[data-sc="'+focus+'"]') || panel.querySelector('button'))?.focus({preventScroll:true});
}
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const readScores = () => post(result && active ? {action:'read',run:active.id} : {action:'read'});
function placement(data) {
  if(!data.entry || data.entry.points!==result?.points) return null;
  const weekly=data.weekly.findIndex(x=>x.current)+1;
  const all=data.all.findIndex(x=>x.current)+1;
  const ranks=[];
  if(weekly) ranks.push('#'+weekly+' week of '+new Date(data.week+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}));
  if(all) ranks.push('#'+all+' all time');
  return {...data.entry,weekly,all,ranks};
}
function scoreForm(data) {
  if(!result)return '';
  const placed=placement(data);
  const {points,final}=result;
  const shown=span==='weekly'?'weekly':'all';
  const message=active.failed?'Check your connection and cookies.':!final?'Finish your run to enter.':
    !points?'Earn points to enter.':placed?placed.ranks.join(' · ') || 'Entered · This run is outside both Top 10 lists.':
    result.sending?'Sending your public entry…':result.listed?'Entry received. Check again for rankings.':'';
  if(message){
    const headline=placed?.[shown]?'You made the NC Top 10!':fmt(points)+' points';
    return '<div class="sc-entry"><div><strong>'+headline+'</strong><p>'+esc(message)+'</p></div>'+
      (placed?action('share','Share my score','golden'):'')+'</div>';
  }
  const counties=data.counties.map(c=>'<option>'+esc(c)+'</option>').join('');
  return '<section class="sc-sign" aria-label="Enter your score">'+
    '<div class="sc-result"><span>YOUR RUN</span><strong>'+fmt(points)+' PTS</strong></div>'+
    '<label for="sc-tag">Initials or nickname</label>'+
    '<input id="sc-tag" type="text" maxlength="10" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-describedby="sc-help" placeholder="'+esc(data.name)+'" value="'+esc(result.tag||'')+'">'+
    '<p id="sc-help">Up to 10 letters. Leave blank to use the suggested name. No full names or contact details.</p>'+
    '<label for="sc-county">NC county <span>Optional</span></label>'+
    '<select id="sc-county"><option value="">Keep county private</option>'+counties+'</select>'+
    '<p id="sc-public">Entering makes your nickname, score and any selected county public. Only your best score appears.</p>'+
    '<div class="sc-pair">'+action('close','Don’t enter')+action('list','Enter score','golden')+'</div><div role="alert"></div></section>';
}
panel.addEventListener('input',e=>{
  if(!result) return;
  if(e.target.id==='sc-tag')result.tag=e.target.value;
  if(e.target.id==='sc-county')result.county=e.target.value;
});
async function board(view='board',focus) {
  const rev=++revision;
  if (!panel.open) frame('North Carolina Top 10','<p>Loading scores…</p>');
  try {
    await pending;
    const data=await readScores();
    if (rev!==revision || !panel.open) return;
    const tab=(v,t)=>'<button data-sc="'+v+'" aria-pressed="'+(v===span)+'">'+t+'</button>';
    const lines=data[span].map((x,i)=>'<li class="'+(x.mine?'mine':'')+'"><i>'+String(i+1).padStart(2,'0')+'</i>'+
      '<span>'+esc(x.name)+(x.mine?' <em>You</em>':'')+
      (i===0?'<small>'+(span==='weekly'?'Weekly':'All-time')+' leader</small>':'')+
      (x.county?'<small>'+esc(x.county)+' County</small>':'')+'</span><b>'+fmt(x.points)+'</b></li>').join('');
    const note=scoreForm(data);
    frame('North Carolina Top 10',note+'<nav>'+tab('weekly','This week')+tab('all','All time')+'</nav>'+
      '<div class="sc-cap"><span>'+(span==='weekly'?'Week of '+esc(data.week)+' · ET':'All weeks')+'</span><span>Points</span></div>'+
      (lines?'<ol>'+lines+'</ol>':'<p class="sc-empty">Take the first spot! Finish a run and choose Enter score.</p>')+
      '<p>One best score per browser. First entry wins ties. Weeks start Monday at midnight Eastern. A game cookie identifies your browser for 30 days.</p>'+
      (result && !data.entry?'<div class="sc-pair">'+action('close','Close scores')+action('share','Share my score')+'</div>':action('close','Back to game','wide')),
      'Storm Shield Carolina',focus);
    const select=panel.querySelector('select');
    if(select){
      select.value=result.county||'';
      panel.querySelector('[data-sc=list]').setAttribute('aria-describedby','sc-public');
    }
  } catch {
    if (revision===rev && panel.open) frame('Scores offline','<p>You can keep playing and share your score. Try the board again later.</p>'+action('board','Try again'));
  }
}
async function submitScore(btn) {
  const tag=panel.querySelector('#sc-tag'), county=panel.querySelector('#sc-county');
  if(!tag || !county || result.sending || result.listed)return;
  const target=result, run=active;
  const nickname=tag.value.trim();
  function problem(message,el){
    if(!btn.isConnected)return;
    panel.querySelector('[role=alert]').textContent=message;
    el.focus();
  }
  if(nickname && !/^[a-zA-Z]{1,10}$/.test(nickname))return problem('Use letters A to Z only, or leave it blank.',tag);
  target.sending=true;
  const controls=panel.querySelectorAll('input,select,.sc-sign button,nav button,[data-sc=share]');
  controls.forEach(c=>c.disabled=true);
  btn.textContent='Entering…';
  panel.querySelector('[role=alert]').textContent='';
  try{
    await post({action:'list',run:run.id,nickname,county:county.value});
    target.listed=true;
    if(panel.open && target===result && panel.querySelector('nav'))await board();
  }catch(err){
    if(!btn.isConnected && panel.open && target===result && panel.querySelector('nav')){target.sending=false;return board();}
    if(err.status===422)problem('Please choose another nickname or leave it blank.',tag);
    else problem(err.status===409?'This run is ineligible or has expired. Try another run.':'Entry not confirmed. Check your connection and reopen the board.',btn);
  }finally{
    target.sending=false;
    controls.forEach(c=>c.disabled=false);
    btn.textContent='Enter score';
    if(btn.isConnected && panel.querySelector('[role=alert]')?.textContent)tag.focus();
  }
}
function paint(cv,points,final,player) {
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#041126';ctx.fillRect(0,0,1080,1350);
  if (art.naturalWidth) {
    const y=Math.round(art.naturalHeight*.39);
    ctx.drawImage(art,0,y,art.width,art.height-y,0,360,1080,825);
  }
  const grad=ctx.createLinearGradient(0,360,0,1185);
  for(const [p,c] of [[0,'#041126'],[.20,'#04112600'],[.65,'#04112600'],[.92,'#041126']]) grad.addColorStop(p,c);
  ctx.fillStyle=grad;ctx.fillRect(0,360,1080,835);
  function text(str,y,color,font,w=940) {
    ctx.textAlign='center';ctx.fillStyle=color;ctx.font=font;ctx.fillText(str,540,y,w);
  }
  const gold='#ffcf42',ice='#84ddfa',white='#fff',navy='#061932';
  ctx.fillStyle=gold;ctx.beginPath();ctx.moveTo(100,44);ctx.lineTo(1000,44);ctx.lineTo(975,120);ctx.lineTo(75,120);ctx.fill();
  text('STORM SHIELD CAROLINA',101,navy,'italic bold 56px Arial');
  const who=player?player.name+(player.county?'  /  '+player.county.toUpperCase()+' COUNTY':''):'NORTH CAROLINA ARCADE';
  text(who,198,ice,'bold 54px Arial');
  text(fmt(points),381,white,'italic 211px Impact, sans-serif',900);
  text(final?'POINTS  /  CAN YOU BEAT ME?':'POINTS SO FAR  /  CAN YOU BEAT ME?',457,gold,'italic 60px Impact, sans-serif');
  if(player?.ranks.length) {
    const rank=player.ranks.join('    /    ').toUpperCase();
    ctx.fillStyle='#041126ed';ctx.fillRect(50,963,980,100);
    ctx.fillStyle=ice;ctx.fillRect(50,963,980,4);
    text(rank,1033,white,'italic bold 49px Arial',925);
  }
  text('PLAY OUR NC ARCADE GAME',1150,gold,'italic 76px Impact, sans-serif');
  text('BillLayneInsurance.com/arcade/',1230,white,'bold 55px Arial');
  text('BILL LAYNE INSURANCE AGENCY',1300,ice,'bold 32px Arial');
}
let challenge='';
async function share() {
  const rev=++revision;
  const {points,final}=result;
  tap('card');
  frame('Share my score','<p>Preparing your image…</p>');
  let player=null;
  if(final && points && !active.failed){
    try {
      await pending;
      if(rev!==revision || !panel.open)return;
      const data=await readScores();
      if(rev!==revision || !panel.open)return;
      player=placement(data);
    }catch{} // Never guess a name or rank when the board is offline.
  }
  if (rev!==revision || !panel.open)return;
  const by=player?player.name+(player.county?' from '+player.county+' County':''):'I';
  const rank=player?.ranks.length?' ('+player.ranks.join(', ')+')':'';
  challenge=by+' scored '+fmt(points)+' points'+rank+' in Storm Shield Carolina! Can you beat me? Play our NC arcade game at https://www.billlayneinsurance.com/arcade/';
  frame('Share my score','<canvas width="1080" height="1350" role="img" aria-label="'+esc(challenge)+'"></canvas>'+
    '<div class="sc-pair">'+action('download','Save image')+action('copy','Copy challenge')+'</div>'+
    '<p>'+(player?'Rankings reflect this moment. ':final?'Only confirmed entries show player details. ':'')+'Nothing posts automatically.</p>'+
    action('board','NC Top 10','wide'),'Storm Shield Carolina · Score card');
  const cv=panel.querySelector('canvas');
  paint(cv,points,final,player);
  try { await art.decode(); if (rev===revision) paint(cv,points,final,player); } catch {}
}
panel.addEventListener('close',()=>{if(!panel.open){revision++;panel.replaceChildren();}});
document.addEventListener('click',async e=>{
  const link=e.target.closest('a');
  if (link) {
    if (link.matches('.rep [data-tap]')) tap(link.dataset.tap);
    return;
  }
  const btn=e.target.closest('[data-sc]');
  if (!btn) return;
  const key=btn.dataset.sc;
  if(key==='close') return panel.close();
  if(key==='board') return board(key);
  if(key==='weekly'||key==='all') {span=key;return board('board',key);}
  if(!result) return;
  if(key==='list') return submitScore(btn);
  if(key==='share') return share();
  if(key==='download') {
    const points=result.points, run=active;
    panel.querySelector('canvas').toBlob(blob=>{
      if (!blob) return msg('Image unavailable.');
      const a=document.createElement('a'); a.download='Storm-Shield-'+points+'.png';
      a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      record({action:'download',event:id()},run,false);if (btn.isConnected) msg('Image ready. Nothing was posted.');
    },'image/png');
  }
  if(key==='copy') {
    const run=active;
    try { await navigator.clipboard.writeText(challenge); record({action:'copy',event:id()},run,false);if (btn.isConnected) msg('Challenge copied. Nothing was posted.'); }
    catch {
      if (!btn.isConnected) return;
      msg('Select and copy this challenge.');
      const field=document.createElement('textarea');
      field.readOnly=true;
      field.value=challenge;
      field.setAttribute('aria-label','Challenge text and game link');
      panel.querySelector('[role=status]').append(field);
      field.focus(); field.select();
    }
  }
},true);
