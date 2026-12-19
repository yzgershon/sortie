'use strict';
// A portable demo that requires no server, login, external assets, or storage.
// The integrated app uses the versioned modules in the release manifest.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../arcade');
const text=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n?/g,'\n');
const hash=data=>"'sha256-"+crypto.createHash('sha256').update(data).digest('base64')+"'";
function seats(){
 const pictures=Object.fromEntries([0,1,2,4,5,6,7].map(n=>[n,'data:image/webp;base64,'+fs.readFileSync(path.join(root,'seat-'+n+'.webp')).toString('base64')]));
 return 'window.WingTextures='+JSON.stringify(pictures)+';\n';
}
function fonts(styles) {
 styles=styles.replace(/url\("(actions|navigation|systems)\.webp"\)/g,(_,name)=>
   'url("data:image/webp;base64,'+fs.readFileSync(path.join(root,name+'.webp')).toString('base64')+'")');
 return styles.replace(/url\("?(?:\/arcade\/)?(rubik-[\w-]+\.woff2)"?\)/g,(_,font)=>
   'url("data:font/woff2;base64,'+fs.readFileSync(path.join(root,font)).toString('base64')+'")');
}
function build(){
 let html=text('standalone.template');
 const files=Array.from(html.matchAll(/<script src="([\w-]+\.js)"><\/script>/g),m=>m[1]);
 if(!files.length||files[files.length-1]!=='demo.js')throw Error('Unexpected script list');
 const js=seats()+files.map(text).join('\n;\n');
 const license=text('OFL.txt');
 const css=fonts(text('style.css'));
 if(/<\/script/i.test(js)||/<\/style/i.test(css)||/-->/.test(license))throw Error('Unsafe inline content');
 const csp="default-src 'none'; style-src "+hash(css)+"; script-src "+hash(js)+
   "; font-src data:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
 html=html.replace(/<meta http-equiv="Content-Security-Policy".*?>/,()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'">')
   .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>\n<!-- Rubik font license\n'+license+'\n-->')
   .replace(/<script src="[\w-]+\.js"><\/script>\s*/g,'')
   .replace('</body>',()=>'<script>'+js+'</script>\n</body>');
 if(/<(script|link|img)\b[^>]+\b(src|href)=/i.test(html)||/\b(?:firebaseapp|googleapis|tachkir)\.com\b|@gmail\./i.test(html))throw Error('Unexpected external dependency');
 return html;
}
// Two pilots on one laptop. Share the exact same simulation and rendering
// as the network demo, with no socket or identity layers in the file.
function buildDuo(){
 const {deck}=require('../multiplayer/preview.cjs');
 const data=['arcade/career.js','arcade/sim.js','arcade/airframes.js','arcade/operations.js','arcade/world.js','arcade/language.js','arcade/cockpit.js','arcade/hud.js','arcade/radio.js','arcade/audio.js','arcade/game.js',
   'multiplayer/controls.js','arcade/duel-screen.js','multiplayer/local.cjs','multiplayer/deck.js'];
 const js=seats()+require('esbuild').buildSync({
   stdin:{contents:data.map(n=>'require("./'+n+'");').join('\n'),resolveDir:path.resolve(root,'..')},
   bundle:true,write:false,platform:'browser',charset:'utf8',minify:true,target:['safari16','chrome110']
 }).outputFiles[0].text.replace(/\r\n?/g,'\n');
 const deckCSS=fonts(text('../multiplayer/deck.css'));
 const planeCSS=fonts(text('style.css'));
 const crest='data:image/png;base64,'+fs.readFileSync(path.resolve(root,'../icons/icon-192.png')).toString('base64');
 const csp="default-src 'none'; style-src "+hash(deckCSS)+' '+hash(planeCSS)+"; script-src "+hash(js)+
   "; font-src data:; img-src data:; frame-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'";
 const plane='<template id="flight-pane"><meta charset="utf-8"><style>'+planeCSS+'</style><div class="shahak-shell" dir="rtl" lang="he"><main tabindex="-1" aria-label="שחק"></main></div></template>';
 const html=deck(['','','']).replace('<title>','<meta http-equiv="Content-Security-Policy" content="'+csp+'"><title>')
   .replace(/\/icons\/icon-192.png/g,crest).replace('הדגמה מקומית','משחק לשניים').replaceAll(' data-origin=""','')
   .replace('<link rel="stylesheet" href="/multiplayer/deck.css">',()=>'<style>'+deckCSS+'</style>\n<!-- Rubik font license\n'+text('OFL.txt')+'\n-->')
   .replace(/<script src="\/multiplayer[\s\S]*?<\/body>/,()=>plane+'<script>'+js+'</script></body>');
 if(!html.includes('id="flight-pane"')||/<script src=|\bWebSocket\b|\/multiplayer\/|firebaseapp\.com|tachkir\.com|@gmail\.|https?:\/\/127\.0\.0\.1/i.test(html))throw Error('Unexpected external capability in offline duel');
 return html;
}
// A script-free launcher doubles as a one-page printable key map.
function buildGuide(){
 const {shortcuts}=require('../multiplayer/preview.cjs');
 const solo=['← ↑ ↓ →','Enter','Space','F','A / D','W','S','V'];
 if(solo.length!==shortcuts.length)throw Error('Update the solo keyboard map');
 const table=shortcuts.map(([action,left,right],i)=>'<tr><th scope="row">'+action+'</th>'+
   [solo[i],right,left].map(k=>'<td><kbd dir="ltr">'+k+'</kbd></td>').join('')+'</tr>').join('');
 const sandbox={window:{}};
 require('node:vm').runInNewContext(text('../js/visuals.js'),sandbox);
 const page=fonts(text('../multiplayer/guide.template')).replace('{{bindings}}',table)
   .replace(/{{(f15|f16|f35)}}/g,(_,model)=>sandbox.window.Visuals.jetPath(model));
 const css=page.match(/<style>([\s\S]*?)<\/style>/)[1];
 const csp="default-src 'none'; style-src "+hash(css)+"; font-src data:; base-uri 'none'; form-action 'none'";
 if(/{{|<script\b|https?:\/\//i.test(page))throw Error('Unexpected portable guide markup');
 return page.replace('<style>',()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'">\n<style>')
   .replace('</head>',()=>'<!-- Rubik font license\n'+text('OFL.txt')+'\n-->\n</head>');
}
if(require.main===module){
 const name=path.resolve(__dirname,'../dev/shahak-offline/Shahak.html');
 const contents=build();
 fs.mkdirSync(path.dirname(name),{recursive:true});
 fs.writeFileSync(name,contents);
 console.log(name+' ('+Buffer.byteLength(contents)+' bytes)');
 const pair=path.join(path.dirname(name),'Shahak-Duo.html'),duo=buildDuo();
 fs.writeFileSync(pair,duo);console.log(pair+' ('+Buffer.byteLength(duo)+' bytes)');
 const guide=path.join(path.dirname(name),'index.html'),page=buildGuide();
 fs.writeFileSync(guide,page);console.log(guide+' ('+Buffer.byteLength(page)+' bytes)');
}
module.exports={build,buildDuo,buildGuide};
