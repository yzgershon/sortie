'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const manifest=require('../release-manifest.json');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const read=file=>fs.readFileSync(path.join(root,file));
const mock={
  'js/auth-config.js':'window.AUTH_CONFIG={clientId:"",allow:[],courses:{}};',
  'js/live-duel.js':'// The public multiplayer service is unavailable in local preview.',
  'js/feedback-config.js':'window.FEEDBACK_CONFIG={endpoint:""};',
  'js/notebook-import-config.js':'window.NOTEBOOK_IMPORT_CONFIG={endpoint:""};',
  'js/cloud-config.js':'window.CLOUD_CONFIG={enabled:false};',
  'js/firebase-adapter.js':'// Local synthetic pair only.'
};
function assets(n,origins){
  const files=new Map();
  function add(name,data){
    const type=types[path.extname(name)];
    if(!type)throw Error('Unexpected test asset');
    files.set('/'+name,{type,data});
  }
  if(!n){
    add('index.html',deck(origins));
    for(const file of ['multiplayer/controls.js','multiplayer/deck.js','multiplayer/deck.css','arcade/rubik-he.woff2','arcade/rubik-latin.woff2','icons/icon-192.png'])add(file,read(file));
    return files;
  }
  for(const key of Object.keys(manifest.files)){
    const name=key.slice(2);
    if(name==='manifest.webmanifest')continue;
    if(!/^(?:index\.html|(?:js|css|icons|assets|arcade)\/[\w.-]+)$/.test(name))throw Error('Unexpected preview file');
    let data=mock[name]||read(name);
    if(name==='index.html'){
      data=data.toString()
        .replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/,'')
        .replace(/<link rel="manifest"[^>]+>/,'')
        .replace(/<link rel="preconnect"[\s\S]*?<link rel="stylesheet" href="css\/app.css">/,'<link rel="stylesheet" href="css/app.css">')
        .replace(/<title>.*?<\/title>/,'<title>שחק · '+(n===1?'נועם':'דניאל')+' · הדגמה מקומית</title>')
        .replace('</head>','<link rel="stylesheet" href="multiplayer/preview.css"></head>')
        .replace('<script defer src="js/app.js">','<script defer src="multiplayer/controls.js"></script>'+
          '<script defer src="multiplayer/client.js" data-seat="'+(n-1)+'" data-deck="'+origins[0]+'"></script><script defer src="js/app.js">');
      if(!data.includes('data-deck=')||data.includes('https://'))throw Error('Check local HTML stubs');
    }
    if(name==='js/app.js'){
      data=data.toString().replace("if ('serviceWorker' in navigator && location.protocol !== 'file:')",'if (false)')
        .replace('autoStart: openCamera','autoStart: false');
      if(!data.includes('if (false)'))throw Error('Refusing to register a service worker in preview');
    }
    add(name,data);
  }
  for(const file of ['multiplayer/controls.js','multiplayer/client.js','multiplayer/preview.css'])add(file,read(file));
  return files;
}
// A separate, disposable demonstration of the two-turn challenge on the
// same pair. No production adapter, account or journal is opened here.
function practiceRound(send){
  let round=null;
  const best=[2680,2920],tally=[0,0,0];
  function refresh(id){
    send(id,{type:'practice',best:best[1-id],round:round&&{
      seed:round.seed,score:round.score,answer:round.answer,mode:round.mode,
      expires:round.expires,mine:round.from===id,series:id?[tally[1],tally[0],tally[2]]:tally
    }});
  }
  function handle(id,msg){
    const {score,seed,mode}=msg;
    const pending=round?.answer===-1&&round.expires>Date.now();
    const valid=Number.isInteger(score)&&score>=0&&score<=99999&&Number.isInteger(seed)&&seed>=0&&seed<=2147483647;
    if(msg.action==='send'&&!pending&&valid&&['combat','circuit'].includes(mode)){
      round={from:id,seed,score,answer:-1,mode,expires:Date.now()+86400000};
    }else if(msg.action==='reply'&&pending&&round.seed===seed&&
      (round.from===id?score===-3:score===-2||valid)){
      round.answer=score;
      if(score>=0)tally[score===round.score?2:score>round.score?id:1-id]++;
    }else{send(id,{type:'practice-reply',ok:false});return;}
    best[id]=Math.max(best[id],score);
    refresh(0);refresh(1);
    send(id,{type:'practice-reply',ok:true});
  }
  return {refresh,handle,get hasRound(){return !!round;}};
}
const shortcuts=[['היגוי','WASD','← ↑ ↓ →'],['ירי רצוף','F','Enter'],['נעילה ושיגור','G','Space'],['נורים','R',','],['גלגול','T','.'],['מבער','E',']'],['בלם','Q','['],['החלפת מבט','V','/']];
function deck(origins){
  const seat=(n,name,move,gun,missile)=>`<article data-player="${n}">
    <header><strong><i></i>${name}</strong><div class="mapping"><span>היגוי <kbd>${move}</kbd></span>
      <span>ירי <kbd>${gun}</kbd></span><span>טיל <kbd>${missile}</kbd></span></div>
      <bdi class="serial">0${n+1}</bdi></header>
    <iframe title="המסך של ${name}" data-origin="${origins[n+1]}" allow="fullscreen"></iframe>
    </article>`;
  return `<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>שחק · דו־קרב חי</title><link rel="icon" href="/icons/icon-192.png">
<link rel="stylesheet" href="/multiplayer/deck.css"></head><body>
<header class="mast"><div class="identity"><img src="/icons/icon-192.png" width="40" height="40" alt="">
 <div><h1>שחק <span>דו־קרב חי</span></h1><small>הדגמה מקומית</small></div></div>
 <p id="hint" role="status">מחברים שני טייסים…</p>
 <div class="deck-tools"><button id="full" type="button" hidden aria-label="מסך מלא" title="מסך מלא" aria-pressed="false">
   <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"/>
   </svg></button>
 <button id="help" type="button" aria-label="מקשי המשחק"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M8 15h8"/></svg><span>מקשים</span></button></div>
</header>
<nav><button data-swap="0" aria-pressed="true">נועם</button><button data-swap="1" aria-pressed="false">דניאל</button></nav>
<main>${seat(0,'נועם','WASD','F','G')}${seat(1,'דניאל','← ↑ ↓ →','Enter','Space')}</main>
<dialog><form method="dialog"><h2>שניים על מקלדת אחת</h2>
<p>בחרו מטוס בכל מסך ולחצו על ״מוכן לקרב״. בהמראה, כל צד שולט במטוס שלו.</p>
<table><thead><tr><th></th><th>דניאל · ימין</th><th>נועם · שמאל</th></tr></thead><tbody>
${shortcuts.map(([name,left,right])=>'<tr><td>'+name+'</td><td><kbd>'+right+'</kbd></td><td><kbd>'+left+'</kbd></td></tr>').join('')}
</tbody></table>
<p>החזיקו את מקש הטיל ושחררו כשהטבעת ירוקה. בנייד אפשר להשתמש בבקרי המגע בכל מסך.</p>
<button>חזרה</button></form></dialog>
<script src="/multiplayer/controls.js"></script><script src="/multiplayer/deck.js"></script></body></html>`;
}
module.exports={assets,practiceRound,deck,shortcuts};
