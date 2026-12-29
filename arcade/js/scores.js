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
  if (!res.ok) throw Error('Scoring unavailable');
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
async function board(view='board',focus) {
  const rev=++revision;
  if (!panel.open) frame('North Carolina Top 10','<p>Loading scores…</p>');
  try {
    await pending;
    const data=await post({action:'read'});
    if (rev!==revision || !panel.open) return;
    const label='Storm Shield Carolina';
    const rows=data[span], mine=rows.findIndex(x=>x.mine);
    const current=!!result;
    let note='';
    if (current) {
      const eligible=result.final && result.points>0 && !active.failed;
      const state=active.failed?'Entry unavailable. Check cookies and connection.':!result.final?'Finish the run to enter.':
        !result.points?'Earn points to enter.':result.listed?(mine>=0?'Best rank #'+(mine+1):'Entered · Outside this Top 10'):'Show this nickname and score publicly?';
      note='<div class="sc-entry"><div><strong>'+fmt(result.points)+' pts · '+data.name+'</strong><p>'+state+'</p></div>'+
        (eligible&&!result.listed?action('list','Enter score','golden'):'')+'</div>';
    }
    const tab=(v,t)=>'<button data-sc="'+v+'" aria-pressed="'+(v===span)+'">'+t+'</button>';
    const lines=rows.map((x,i)=>'<li class="'+(x.mine?'mine':'')+'"><i>'+String(i+1).padStart(2,'0')+'</i>'+
      '<span>'+x.name+(x.mine?' <em>You</em>':'')+'</span><b>'+fmt(x.points)+'</b></li>').join('');
    frame('North Carolina Top 10',note+'<nav>'+tab('weekly','This week')+tab('all','All time')+'</nav>'+
      '<div class="sc-cap"><span>'+(span==='weekly'?'Week of '+data.week+' · ET':'All weeks')+'</span><span>Points</span></div>'+
      (lines?'<ol>'+lines+'</ol>':'<p class="sc-empty">Take the first spot! Finish a run and choose Enter score.</p>')+
      '<p>One best per browser across all modes. Ties favor the first entry. Weeks start Monday at midnight Eastern. A game cookie remembers your nickname for 30 days. Clearing it starts a new entry.</p>'+
      (current?'<div class="sc-pair">'+action('close','Close scores')+action('share','Share my score')+'</div>':action('close','Back to game','wide')),label,focus);
  } catch {
    if (revision===rev) frame('Scores offline','<p>You can keep playing and share your score. Try the board again later.</p>'+action('board','Try again'));
  }
}
function paint(cv,points,final) {
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#041126';ctx.fillRect(0,0,1080,1350);
  if (art.naturalWidth) {
    const y=Math.round(art.naturalHeight*.39);
    ctx.drawImage(art,0,y,art.width,art.height-y,0,405,1080,825);
  }
  const grad=ctx.createLinearGradient(0,400,0,1230);
  for(const [p,c] of [[0,'#041126'],[.18,'#04112600'],[.74,'#04112600'],[.86,'#041126']]) grad.addColorStop(p,c);
  ctx.fillStyle=grad; ctx.fillRect(0,400,1080,835);
  function text(str,y,color,font,w=940) {
    ctx.textAlign='center';ctx.fillStyle=color;ctx.font=font;ctx.fillText(str,540,y,w);
  }
  ctx.fillStyle='#ffcf42';ctx.fillRect(80,64,920,78);
  text('STORM SHIELD CAROLINA',123,'#061932','italic bold 56px Arial');
  text(fmt(points),365,'#ffffff','italic 250px Impact, sans-serif',900);
  text(final?'POINTS  /  CAN YOU BEAT ME?':'POINTS SO FAR  /  CAN YOU BEAT ME?',460,'#ffcf42','italic 62px Impact, sans-serif');
  text('PLAY OUR NC ARCADE GAME',1140,'#ffcf42','italic 76px Impact, sans-serif');
  text('BillLayneInsurance.com/arcade/',1224,'white','bold 55px Arial');
  text('BILL LAYNE INSURANCE AGENCY',1300,'#84ddfa','bold 30px Arial');
}
async function share() {
  const rev=++revision;
  const {points,final}=result;
  tap('card');
  frame('Share my score','<canvas width="1080" height="1350" role="img" aria-label="Storm Shield Carolina. '+fmt(points)+' points"></canvas>'+
    '<div class="sc-pair">'+action('download','Save image')+action('copy','Copy challenge')+'</div>'+
    '<p>Save the image or copy your challenge and game link. Nothing posts automatically.</p>','Storm Shield Carolina · Score card');
  const cv=panel.querySelector('canvas');
  paint(cv,points,final);
  try { await art.decode(); if (rev===revision) paint(cv,points,final); } catch {}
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
  if(key==='list') {
    btn.disabled=true;
    const target=result;
    const ok=await record({action:'list'},active,false);
    if(!ok){ btn.disabled=false; return msg('Entry unavailable. Only eligible completed runs can rank.'); }
    target.listed=true;
    if(panel.open && btn.isConnected) return board();
  }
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
    const challenge='I scored '+fmt(result.points)+' points in Storm Shield Carolina! Can you beat me? Play our NC arcade game at https://www.billlayneinsurance.com/arcade/';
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
