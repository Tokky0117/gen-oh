// Primary arena only. No network needed after successful pre-cache.
const scope=new URL(self.registration.scope);
const key='gen-oh-fairy-primary-__BUILD_ID__:'+scope.pathname;
const assets=['index.html','arena.html','stockfish.js','stockfish.wasm','stockfish.worker.js','teacher-client.js','NOTICES.html','AUTHORS','Copying.txt'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(key);
 try{await cache.addAll(assets.map(a=>new Request(new URL(a,scope),{cache:'reload'})));}
 catch(e){await caches.delete(key);throw e;}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('gen-oh-fairy-primary-')&&name.endsWith(':'+scope.pathname)&&name!==key)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 event.respondWith((async()=>{
  const relative=u.pathname.slice(scope.pathname.length)||'index.html';
  const cache=await caches.open(key);
  const response=assets.includes(relative)?await cache.match(new URL(relative,scope)):null;
  const r=response||await fetch(req);
  if(r.type==='opaque'||r.status===0)return r;
  const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');
  return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});
 })());
});
