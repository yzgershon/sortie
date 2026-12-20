const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const {root}=require('./support.cjs');
const source=fs.readFileSync(path.join(root,'sw.js'),'utf8'),release=JSON.parse(fs.readFileSync(path.join(root,'release-manifest.json'),'utf8'));
let checks=0;
function harness() {
 const handlers={},bins=new Map([['another-app-cache',new Map()],['sortie-v21-shell',new Map()],['sortie-v22-shell',new Map([['./index.html',new Response('previous healthy shell')]])]]);
 const state={mode:'good',fail:null,skip:0,claimed:0,requests:0,requested:[],active:0,peak:0};
 const caches={keys:async()=>Array.from(bins.keys()),delete:async k=>bins.delete(k),open:async name=>{
  if(!bins.has(name))bins.set(name,new Map());const data=bins.get(name);
  return {put:async(k,v)=>data.set(k,v.clone()),match:async k=>data.get(k)?.clone()};
 }};
 const context={URL,Response,AbortController,crypto:crypto.webcrypto,Uint8Array,setTimeout:(fn,ms)=>setTimeout(fn,ms===750?1:ms),clearTimeout,caches,
 fetch:async (request,options)=>{state.requests++;const key=typeof request==='string'?request:'./'+new URL(request.url).pathname.replace('/sortie/','');
  state.requested.push(key);
  if(state.observe)state.observe(key,options.cache);
  if(state.timed&&state.timed.has(key)&&state.timed.get(key)>0){
   state.timed.set(key,state.timed.get(key)-1);
   const e=Error('interrupted');e.name='AbortError';throw e;
  }
  if(state.stale&&options.cache==='force-cache')return new Response('prior release contents');
  if(state.delay){
   state.peak=Math.max(state.peak,++state.active);await new Promise(r=>setTimeout(r,state.delay));state.active--;
  }
  if(state.once?.has(key)){
   state.once.delete(key);
   return key.endsWith('.js')?new Response('stale CDN copy'):new Response('try again',{status:503});
  }
  if(state.mode==='offline')throw Error('offline');if(state.fail===key||state.mode==='503')return new Response('error',{status:503});
  if(state.mode==='mixed'&&key.endsWith('.js'))return new Response('different release');
  if(key==='./release-manifest.json')return Response.json(release);
  return new Response(fs.readFileSync(path.join(root,key)));
 },self:{location:{origin:'https://example.test'},registration:{scope:'https://example.test/sortie/'},addEventListener:(k,fn)=>handlers[k]=fn,
  skipWaiting:async()=>{state.skip++;},clients:{matchAll:async()=>[{url:'https://example.test/sortie/index.html'}],claim:async()=>{state.claimed++;}}}};
 vm.runInNewContext(source,context);
 const lifecycle=async name=>{let p;handlers[name]({waitUntil:x=>p=x});return p;};
 const request=async(key,navigate=false)=>{let p;handlers.fetch({request:{url:'https://example.test/sortie/'+key.replace('./',''),method:'GET',mode:navigate?'navigate':'cors'},respondWith:x=>p=x});return p;};
 return{state,bins,lifecycle,request};
}
(async()=>{
 for(const file of Object.keys(release.files)){
  const h=harness();h.state.fail=file;await assert.rejects(h.lifecycle('install'));assert.equal(h.state.skip,0);assert.ok(h.bins.has('sortie-v22-shell'));assert.ok(!h.bins.has(release.version+'-shell'));checks++;console.log('PASS interrupted install keeps previous release: '+file);
 }
 const warm=harness(),previous=warm.bins.get('sortie-v22-shell');
 const key=release.version+'-shell',auth='./js/auth-config.js',app='./js/app.js',css='./css/app.css',missing='./arcade/game.js',manifestPath='./release-manifest.json';
 for(const f of Object.keys(release.files))previous.set(f,new Response(fs.readFileSync(path.join(root,f))));
 previous.set(app,new Response('previous app'));previous.set(css,new Response('damaged file'));previous.delete(missing);
 previous.set(auth,new Response('obsolete enrollment'));
 await warm.lifecycle('install');
 assert.deepEqual(warm.state.requested.sort(),[manifestPath,auth,app,css,missing].sort());
 assert.equal(await previous.get(css).text(),'damaged file');
 assert.equal(await previous.get(app).text(),'previous app');
 assert.equal(warm.bins.get(key).size,Object.keys(release.files).length+1);
 for(const [file,hash] of Object.entries(release.files)){
  assert.equal(crypto.createHash('sha256').update(Buffer.from(await warm.bins.get(key).get(file).clone().arrayBuffer())).digest('hex'),hash,file);
 }
 checks++;console.log('PASS verified reuse, repair, fresh access and untouched older shell');
 warm.state.requested=[];
 await warm.lifecycle('install');
 assert.deepEqual(warm.state.requested,[manifestPath,auth]);
 checks++;console.log('PASS worker-only update preserves all pinned files and refreshes access');
 const cold=harness();cold.state.delay=3;
 await cold.lifecycle('install');assert.equal(cold.state.peak,4);
 assert.equal(cold.state.requests,Object.keys(release.files).length+1);
 checks++;console.log('PASS cold install limits concurrent downloads to four');
 const retry=harness();
 retry.state.once=new Set(['./release-manifest.json','./css/features.css','./arcade/game.js']);
 await retry.lifecycle('install');
 assert.equal(retry.state.requests,Object.keys(release.files).length+4);
 const recoveredGame=retry.bins.get(release.version+'-shell').get('./arcade/game.js');
 assert.equal(await recoveredGame.text(),fs.readFileSync(path.join(root,'arcade/game.js'),'utf8'));
 checks++;console.log('PASS only failed files are retried, including wrong-version bytes');
 const outage=harness();outage.state.once=new Set(Object.keys(release.files));
 await assert.rejects(outage.lifecycle('install'));assert(!outage.bins.has(release.version+'-shell'));
 assert.ok(outage.bins.has('sortie-v22-shell'));checks++;console.log('PASS the retry budget bounds a broad outage without a partial shell');
 const slow=harness(),requests=[],first=Object.keys(release.files).slice(0,4);
 for(const name of ['sortie-v21-shell','sortie-v22-shell'])slow.bins.delete(name);
 slow.state.timed=new Map(first.map(k=>[k,2]));slow.state.observe=(k,c)=>requests.push([k,c]);
 await slow.lifecycle('install');
 assert(slow.bins.get(key).size===Object.keys(release.files).length+1);
 for(const k of first)assert.deepEqual(requests.filter(x=>x[0]===k).map(x=>x[1]),['force-cache','reload','reload']);
 assert(requests.filter(x=>x[0]===manifestPath||x[0]===auth).every(x=>x[1]==='no-store'));
 checks++;console.log('PASS two simultaneous rounds of four stalled files recover, fresh configuration requested');
 const stale=harness();for(const name of ['sortie-v21-shell','sortie-v22-shell'])stale.bins.delete(name);
 stale.state.stale=true;await stale.lifecycle('install');
 assert.equal(stale.bins.get(key).size,Object.keys(release.files).length+1);
 assert.equal(stale.state.requests,Object.keys(release.files).length*2);
 for(const [f,h] of Object.entries(release.files))assert.equal(crypto.createHash('sha256').update(Buffer.from(await stale.bins.get(key).get(f).clone().arrayBuffer())).digest('hex'),h);
 checks++;console.log('PASS all old browser cache bytes are replaced with verified content, even when more than four are stale');
 const exhausted=harness();exhausted.state.timed=new Map(Object.keys(release.files).map(k=>[k,1]));
 await assert.rejects(exhausted.lifecycle('install'));assert(!exhausted.bins.has(key));assert(exhausted.bins.has('sortie-v22-shell'));
 checks++;console.log('PASS persistent timeouts end safely and never replace the existing shell');
 const h=harness();await h.lifecycle('install');assert.equal(h.state.skip,0);await h.lifecycle('activate');assert.equal(h.state.claimed,1);assert.ok(h.bins.has('another-app-cache'));assert.ok(h.bins.has('sortie-v22-shell'));assert.ok(!h.bins.has('sortie-v21-shell'));checks++;console.log('PASS activation preserves unrelated and previous caches');
 const n=h.state.requests;await h.request('./js/app.js');assert.equal(h.state.requests,n);
 await h.request('./js/auth-config.js');assert.equal(h.state.requests,n+1);
 checks++;console.log('PASS ready shell avoids network on pinned files and refreshes access');
 const shell=h.bins.get(release.version+'-shell');shell.set('./js/app.js',new Response('corrupt'));
 const recovered=await h.request('./js/app.js');assert.equal(await recovered.text(),fs.readFileSync(path.join(root,'js/app.js'),'utf8'));
 checks++;console.log('PASS damaged cached file replaced only with a verified copy');
 for(const mode of ['503','offline','mixed']){
  h.state.mode=mode;
  for(const file of ['./index.html','./js/app.js','./css/app.css']){
   const r=await h.request(file,file.endsWith('.html'));assert.equal(r.status,200);assert.equal(crypto.createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex'),release.files[file]);checks++;console.log('PASS '+mode+' returns verified '+file);
  }
 }
 console.log(checks+' worker checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
