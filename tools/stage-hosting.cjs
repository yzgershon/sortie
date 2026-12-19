// Build the Firebase Hosting copy of the same checked release served by Pages.
// Never point Hosting at the checkout or at the private dev/ directory itself.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'dev', 'hosting-public');
const read = file => fs.readFileSync(path.join(root, file));
execFileSync(process.execPath, ['tools/build-release.cjs', '--check'], { cwd: root, stdio: 'inherit' });
const manifest = JSON.parse(read('release-manifest.json'));
const files = new Map();
for (const [relative, digest] of Object.entries(manifest.files)) {
  if (!/^\.\/(?:index\.html|manifest\.webmanifest|arcade\/(?:[\w.-]+\.(?:js|css|woff2|webp)|OFL\.txt)|(?:js|css|icons|assets)\/[\w.-]+\.(?:js|css|png|jpg))$/.test(relative)) {
    throw Error('Unexpected release path: ' + relative);
  }
  const data = read(relative);
  if (crypto.createHash('sha256').update(data).digest('hex') !== digest) throw Error('Changed during build: ' + relative);
  files.set(relative.slice(2), data);
}
for (const file of ['sw.js', 'release-manifest.json']) files.set(file, read(file));

// Do not publish a left-over file or remove a user's files to clean the build.
function inspect(dir, prefix) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory()) inspect(path.join(dir, entry.name), name + '/');
    else if (!entry.isFile() || !files.has(name)) throw Error('Unexpected file in hosting output: ' + name);
  }
}
fs.mkdirSync(publicDir, { recursive: true });
if (fs.lstatSync(publicDir).isSymbolicLink()) throw Error('Unexpected link at hosting output');
inspect(publicDir, '');
for (const [file, data] of files) {
  const target = path.join(publicDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}
console.log('Staged ' + files.size + ' public files for ' + manifest.version + '.');
