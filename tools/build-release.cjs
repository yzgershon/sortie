// Deterministic manifest of deployable files; no local/private inputs.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),vm=require('vm');
const root=path.resolve(__dirname,'..');
const check=process.argv.includes('--check'),next=process.argv.includes('--next');
if(next&&check)throw Error('Use either --next or --check');
const pending=new Map();
const read=name=>pending.get(name)||fs.readFileSync(path.join(root,name));
const app=read('js/app.js').toString(),worker=read('sw.js').toString();
const build=app.match(/var BUILD = '([^']+)'/)[1];
let version=worker.match(/var VERSION = '([^']+)'/)[1];
if(version!=='sortie-'+build)throw Error('BUILD and VERSION must match');
const parts=/^v(\d+)\.(\d+)\.(\d+)$/.exec(build);
if(!parts)throw Error('Expected a release number such as v2.1.45');
if(next){
  // Increment only the release number. A new announcement is a separate choice.
  const upcoming='v'+parts[1]+'.'+parts[2]+'.'+(BigInt(parts[3])+1n);
  pending.set('js/app.js',Buffer.from(app.replace("var BUILD = '"+build+"'", "var BUILD = '"+upcoming+"'")));
  pending.set('sw.js',Buffer.from(worker.replace("var VERSION = '"+version+"'", "var VERSION = 'sortie-"+upcoming+"'")));
  version='sortie-'+upcoming;
}
const html=read('index.html').toString();
const globals={};for(const file of ['js/strings.js','js/courses.js','js/auth-config.js'])vm.runInNewContext(read(file).toString(),{window:globals});
const config=globals.AUTH_CONFIG;
// Explicit null means the member picks a course. Missing keys still fail.
if(new Set(config.allow).size!==config.allow.length||config.allow.some(h=>!/^[a-f0-9]{64}$/.test(h)||(config.courses[h]!==null&&!globals.Courses.get(config.courses[h]))))throw Error('Invalid allowlist or course assignment.');
for(const file of ['js/app.js','js/features.js','js/friends.js','js/arena.js','js/insignia.js','js/summary.js','js/weekly.js','js/instructor.js','js/notebook-import.js','js/notebook-camera.js','js/departure.js','js/reminders.js'])for(const match of read(file).toString().matchAll(/\bT\.([A-Za-z]\w*)/g))if(!(match[1] in globals.T))throw Error('Missing Hebrew string: '+match[1]);
const names=['index.html','manifest.webmanifest','assets/cockpit.jpg','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/notification-badge.png','icons/apple-touch-icon.png'];
names.push('assets/sortie-adir.jpg','assets/sortie-sufa.jpg','assets/sortie-raam.jpg','assets/sortie-journal.jpg','assets/badge.png');
for(const match of html.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)(?:\?[^\"]*)?"/g))names.push(match[1]);
// The flight game is loaded only from Home or an accepted friend card.
for(const file of ['style.css','OFL.txt','rubik-he.woff2','rubik-latin.woff2','career.js','sim.js','airframes.js','language.js','cockpit.js','radio.js','actions.webp','navigation.webp','systems.webp',
  'seat-0.webp','seat-1.webp','seat-2.webp','seat-4.webp','seat-5.webp','seat-6.webp','seat-7.webp','operations.js','world.js','hud.js','audio.js','duel-screen.js','frames.js','team.js','game.js','shared.js'])names.push('arcade/'+file);
const files={};for(const name of [...new Set(names)].sort()){if(name.endsWith('.js'))new vm.Script(read(name).toString(),{filename:name});files['./'+name]=crypto.createHash('sha256').update(read(name)).digest('hex');}
const expected=JSON.stringify({version,files},null,2)+'\n';
if(check){
  if(read('release-manifest.json').toString()!==expected)throw Error('Release manifest is stale. Run node tools/build-release.cjs.');
}else{
  // Validate the whole release before changing any version or digest.
  pending.set('release-manifest.json',expected);
  for(const [name,bytes] of pending)fs.writeFileSync(path.join(root,name),bytes);
}
process.stdout.write('Verified release manifest: '+version+', '+Object.keys(files).length+' files\n');
