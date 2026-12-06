// Temporary Pages layout simulation only. No deployment or license grant.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const [manifestPath,stable,preview,tools]=process.argv.slice(2);
const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
assert.equal(m.publicReleaseApproved,false);assert.equal(m.engineOrigin,'source-rebuilt');
const root=path.resolve(m.root),dest=path.resolve(m.dest),pub=path.join(root,'gen-oh');
assert.equal(dest,path.join(root,'test','teacher-arena'));
assert(!fs.existsSync(pub));
execFileSync('python3',[path.join(stable,'scripts/build_pages.py'),stable,preview,pub]);
const tool=path.join(pub,'tools','transform');fs.mkdirSync(tool,{recursive:true});
fs.copyFileSync(path.join(tools,'tools','transform','index.html'),path.join(tool,'index.html'));
const test=path.join(pub,'test');
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const protectedFiles=['index.html','sw.js','tools/transform/index.html'].map(n=>[n,hash(path.join(pub,n))]);
fs.cpSync(dest,path.join(test,'teacher-arena'),{recursive:true,errorOnExist:true,force:false});
// Preserve existing root/test manifest and legacy prototype as an explicit alternate entry.
// This launcher is a proposal for the develop URL only, not a release authorization.
fs.copyFileSync(path.join(test,'index.html'),path.join(test,'legacy.html'));
fs.writeFileSync(path.join(test,'index.html'),'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>幻王 TEST</title><meta http-equiv="refresh" content="0;url=./teacher-arena/"><p><a href="./teacher-arena/">幻王統合開発版へ</a></p></html>\n');
// The old TEST worker caches the old prototype index. Replace it in this simulation
// with a minimal retirement worker, scoped to /gen-oh/test/ only. The integrated
// worker will own the child path; root and tool workers are not changed.
fs.writeFileSync(path.join(test,'sw.js'),"self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('gen-oh-test-'))await caches.delete(k);await self.clients.claim();await self.registration.unregister();})()));\n");
for(const [n,h] of protectedFiles)assert.equal(hash(path.join(pub,n)),h,n);
for(const n of fs.readdirSync(dest))assert.equal(hash(path.join(dest,n)),hash(path.join(test,'teacher-arena',n)),n);
m.pagesDryRun=true;fs.writeFileSync(manifestPath,JSON.stringify(m,null,2)+'\n');
console.log('Pages layout simulated; protected paths unchanged; no deployment.');
