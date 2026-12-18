const cp=require('child_process');
for(const file of ['cloud-rules','cloud-adapter','cloud-adapter-browser','instructor-sync-browser']){
 if(process.argv.includes('--browser-only')&&file!=='cloud-adapter-browser')continue;
 const duel=file==='cloud-adapter-browser'&&process.argv.includes('--duels');
 // Cloudflare distributes an x64 workerd for Windows. The rest of the
 // Firebase tests use the host's native Node install.
 const node=duel&&process.platform==='win32'&&process.arch==='arm64'?
   require('node:path').resolve(__dirname,'../dev/node-x64/node_modules/node-win-x64/bin/node.exe'):process.execPath;
 const r=cp.spawnSync(node,['tests/'+file+'.cjs',...(duel?['--duels']:[])],{stdio:'inherit',windowsHide:true,timeout:duel?160000:100000});
 if(r.status!==0){if(r.error)console.error(r.error.message);process.exit(1);}
}
