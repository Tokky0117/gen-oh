const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const [root,out]=process.argv.slice(2);
const prefix='test/teacher-arena/',html=fs.readFileSync(path.join(root,prefix,'arena.html'),'utf8');
const version=html.match(/id="appVersion">([^<]+)/)?.[1],build=html.match(/id="appBuild">([^<]+)/)?.[1];
assert.match(version,/^v\d+\.\d+\.\d+ TEST$/);assert.match(build,/^[a-f0-9]{12}$/);
const names=['test/index.html','test/sw.js',...fs.readdirSync(path.join(root,prefix)).filter(n=>fs.statSync(path.join(root,prefix,n)).isFile()).sort().map(n=>prefix+n)];
const files=Object.fromEntries(names.map(n=>[n,createHash('sha256').update(fs.readFileSync(path.join(root,n))).digest('hex')]));
assert(files[prefix+'arena.html']&&files[prefix+'stockfish.wasm']&&files[prefix+'SHA256SUMS.txt']);
fs.writeFileSync(out,JSON.stringify({version,build,files},null,2)+'\n');
