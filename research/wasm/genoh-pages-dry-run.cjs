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
// Preserve a pre-upgrade snapshot for migration tests, including its active SW.
fs.cpSync(pub,path.join(root,'legacy-pages','gen-oh'),{recursive:true});
fs.cpSync(dest,path.join(test,'teacher-arena'),{recursive:true,errorOnExist:true,force:false});
fs.copyFileSync(path.join(test,'index.html'),path.join(test,'legacy.html'));
// Cache the entry launcher itself so the existing installed PWA start_url works offline.
// The parent worker handles ONLY the launcher, never the child engine or unrelated tools.
const launcher='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><title>幻王 TEST</title><p><a href="./teacher-arena/">幻王統合開発版へ</a></p><script>(async()=>{try{if(navigator.serviceWorker)await Promise.race([navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}),new Promise(r=>setTimeout(r,3000))]);}catch(e){}location.replace("./teacher-arena/");})();</script></html>\n';
fs.writeFileSync(path.join(test,'index.html'),launcher);
const cache='gen-oh-test-launcher-'+hash(path.join(test,'index.html')).slice(0,16);
const worker=`const CACHE=${JSON.stringify(cache)},SCOPE=new URL(self.registration.scope),INDEX=new URL("index.html",SCOPE).href;
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll([INDEX,new URL("manifest.webmanifest",SCOPE).href,new URL("icon-192.png",SCOPE).href,new URL("icon-512.png",SCOPE).href]);await self.skipWaiting();})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("gen-oh-test-")&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==SCOPE.origin)return;
if(e.request.mode==="navigate"&&(u.pathname===SCOPE.pathname||u.pathname===new URL(INDEX).pathname)){e.respondWith(fetch(e.request).catch(async()=>{const c=await caches.open(CACHE);return await c.match(INDEX)||Response.error();}));return;}
if(["manifest.webmanifest","icon-192.png","icon-512.png"].some(n=>new URL(n,SCOPE).href===u.href))e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)));});\n`;
fs.writeFileSync(path.join(test,'sw.js'),worker);
m.launcherCache=cache;
for(const [n,h] of protectedFiles)assert.equal(hash(path.join(pub,n)),h,n);
for(const n of fs.readdirSync(dest))assert.equal(hash(path.join(dest,n)),hash(path.join(test,'teacher-arena',n)),n);
m.pagesDryRun=true;fs.writeFileSync(manifestPath,JSON.stringify(m,null,2)+'\n');
console.log('Pages layout simulated; protected paths unchanged; no deployment.');
