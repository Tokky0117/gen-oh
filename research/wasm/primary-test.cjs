// Static hosting simulation: no server COOP/COEP headers, only scoped SW.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {initial,advance,legal,usi}=require('../shogi/engine.cjs');
const manifest=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),output=process.argv[3],root=manifest.root;
assert.equal(manifest.publicReleaseApproved,false);assert.equal(manifest.mode,'primary');assert.equal(manifest.sourceCandidateRebuild,true);
const prefix='/test/teacher-arena/';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip','.txt':'text/plain'};
let blockNetwork=false,blockedRequests=0;
const server=http.createServer((req,res)=>{
 if(blockNetwork){blockedRequests++;req.socket.destroy();return;}
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'||(!u.pathname.startsWith(prefix)&&u.pathname!=='/test/shogi-arena.html')){res.writeHead(404);return res.end();}
 const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain','Cache-Control':'no-store'});
 fs.createReadStream(file).pipe(res);
});
const report={sourceCandidateRebuild:manifest.sourceCandidateRebuild,packageVerified:manifest.packageVerified,sourceSha256:manifest.sourceSha256,sourceBytes:manifest.sourceBytes,sourceEntryCount:manifest.sourceEntryCount,tests:{}};
async function run(browserType,origin,name){
 const browser=await browserType.launch();
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  await page.goto(origin+prefix);
  await page.waitForURL('**/arena.html',{timeout:20000});
  await page.waitForFunction(()=>crossOriginIsolated&&navigator.serviceWorker.controller?.scriptURL.endsWith('/teacher-arena/sw.js'));
  assert(await page.evaluate(()=>typeof SharedArrayBuffer==='function'));
  assert.equal(await page.locator('#model').inputValue(),'teacher');assert.equal(await page.locator('#model option').count(),1);
  await page.selectOption('#side','-1');await page.click('#start');
  await page.waitForFunction(()=>rows.length===1&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
  const first=await page.evaluate(()=>JSON.parse(JSON.stringify(rows[0])));
  assert.equal(first.move,'7g7f');assert.equal(first.evaluation.value,92);assert.equal(first.candidates.length,3);
  let cursor=initial();const action=legal(cursor).find(a=>usi(a)===first.move);assert(action);cursor=advance(cursor,action);
  await page.selectOption('#budget','4');await page.click('#start');
  await page.waitForFunction(()=>rows.length===1&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
  const shallow=await page.evaluate(()=>JSON.parse(JSON.stringify(rows[0])));
  assert(shallow.depth<=4&&legal(initial()).some(a=>usi(a)===shallow.move));
  // Verify the deep preset before disconnecting.
  await page.selectOption('#budget','12');await page.click('#start');
  await page.waitForFunction(()=>rows.length===1&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
  const deep=await page.evaluate(()=>JSON.parse(JSON.stringify(rows[0])));
  assert(deep.depth>8&&deep.depth<=12&&legal(initial()).some(a=>usi(a)===deep.move));
  console.log('primary-online-presets',name,JSON.stringify({standard:first.depth,shallow:shallow.depth,deep:deep.depth}));
  const cached=await page.evaluate(async()=>{const names=await caches.keys();const key=names.find(n=>n.startsWith('gen-oh-fairy-primary-'));return key?(await (await caches.open(key)).keys()).map(r=>new URL(r.url).pathname.split('/').pop()):[];});
  for(const name of ['index.html','arena.html','stockfish.js','stockfish.wasm','stockfish.worker.js','teacher-client.js'])assert(cached.includes(name),'Missing cached asset: '+name);
  // WebKit's Playwright offline emulation failed at navigation in the previous run.
  // Both browsers are tested against a physically unavailable origin. Chromium
  // additionally uses browser offline emulation. Do not equate these conditions.
  await page.close();blockNetwork=true;blockedRequests=0;
  assert.equal(context.pages().length,0);
  if(name==='chromium')await context.setOffline(true);
  const offlinePage=await context.newPage();
  offlinePage.on('pageerror',e=>console.log('primary-page-error',name,String(e)));
  let offline,networkRequests;
  try{
   await offlinePage.goto(origin+prefix+'index.html',{waitUntil:'domcontentloaded',timeout:20000});
   await offlinePage.waitForURL('**/arena.html',{timeout:20000});
   await offlinePage.waitForFunction(()=>crossOriginIsolated&&document.querySelector('#status').textContent.includes('あなたの手番'));
   await offlinePage.selectOption('#side','-1');await offlinePage.click('#start');
   await offlinePage.waitForFunction(()=>rows.length===1&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
   offline=await offlinePage.evaluate(()=>JSON.parse(JSON.stringify(rows[0])));
   assert.equal(offline.move,'7g7f');assert.equal(offline.evaluation.value,92);
   networkRequests=blockedRequests;
  }finally{
   blockNetwork=false;
   if(name==='chromium')await context.setOffline(false);
  }
  const nextPage=offlinePage;
  const notices=await nextPage.request.get(origin+prefix+'NOTICES.html');assert(notices.ok());assert((await notices.text()).includes(manifest.sourceName));
  const license=await nextPage.request.get(origin+prefix+'Copying.txt');assert(license.ok());assert((await license.text()).includes('GNU GENERAL PUBLIC LICENSE'));
  await nextPage.goto(origin+'/test/shogi-arena.html');await nextPage.waitForFunction(()=>document.querySelector('#model option[value=teacher]')?.disabled);
  assert(await nextPage.evaluate(()=>!crossOriginIsolated));
  return {pass:true,teacherMove:first.move,teacherScore:first.evaluation.value,shallowMove:shallow.move,shallowDepth:shallow.depth,deepDepth:deep.depth,offlineMove:offline.move,originUnavailable:true,browserOfflineEmulation:name==='chromium',blockedNetworkRequests:networkRequests,cachedAssets:cached.length,isolatedScope:true,notices:true,license:true};
 }finally{blockNetwork=false;await browser.close();}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{for(const [name,b] of [['chromium',chromium],['webkit',webkit]]){try{report.tests[name]=await run(b,origin,name);}catch(e){report.tests[name]={pass:false,error:String(e)};}console.log('primary-release-test',name,JSON.stringify(report.tests[name]));}}
 finally{server.close();fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');fs.rmSync(root,{recursive:true,force:true});}
 if(!Object.values(report.tests).every(t=>t.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
