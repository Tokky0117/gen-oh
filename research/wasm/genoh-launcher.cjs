// Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only
// Source of the parent launcher and scoped worker, not a deploy command.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
function installLauncher(test,approved=false){
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const launcher='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><title>幻王 TEST</title><p><a href="./teacher-arena/">幻王統合開発版へ</a> / <a href="./teacher-arena/NOTICES.html">ライセンス・ソース</a></p><script>(async()=>{try{if(navigator.serviceWorker)await Promise.race([navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}),new Promise(r=>setTimeout(r,3000))]);}catch(e){}location.replace("./teacher-arena/");})();</script></html>\n';
fs.writeFileSync(path.join(test,'index.html'),approved?launcher.replace('<!doctype html>','<!doctype html><!-- Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only; see teacher-arena/Copying.txt -->'):launcher);
const cache='gen-oh-test-launcher-'+hash(path.join(test,'index.html')).slice(0,16);
const worker=`const CACHE=${JSON.stringify(cache)},SCOPE=new URL(self.registration.scope),INDEX=new URL("index.html",SCOPE).href;
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll([INDEX,new URL("manifest.webmanifest",SCOPE).href,new URL("icon-192.png",SCOPE).href,new URL("icon-512.png",SCOPE).href]);await self.skipWaiting();})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("gen-oh-test-")&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==SCOPE.origin)return;
if(e.request.mode==="navigate"&&(u.pathname===SCOPE.pathname||u.pathname===new URL(INDEX).pathname)){e.respondWith(fetch(e.request).catch(async()=>{const c=await caches.open(CACHE);return await c.match(INDEX)||Response.error();}));return;}
if(["manifest.webmanifest","icon-192.png","icon-512.png"].some(n=>new URL(n,SCOPE).href===u.href))e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)));});\n`;
fs.writeFileSync(path.join(test,'sw.js'),(approved?'// Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only; see teacher-arena/Copying.txt\n':'')+worker);

return cache;
}
module.exports={installLauncher};
if(require.main===module)installLauncher(process.argv[2],true);
