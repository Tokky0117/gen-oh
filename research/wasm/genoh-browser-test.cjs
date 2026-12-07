const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const manifest=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),output=process.argv[3],root=manifest.root;
assert.equal(manifest.mode,'integrated');assert(typeof manifest.publicReleaseApproved==='boolean');if(manifest.publicReleaseApproved)assert.equal(manifest.engineOrigin,'source-rebuilt');assert(manifest.sourceCandidateRebuild&&manifest.verifiedRebuiltFiles>=10);
const pages=manifest.pagesDryRun===true;
const prefix=pages?'/gen-oh/test/teacher-arena/':'/test/teacher-arena/',types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip','.txt':'text/plain'};
let blockNetwork=false,blockedRequests=0,legacyPages=false;
const server=http.createServer((req,res)=>{
 if(blockNetwork){blockedRequests++;req.socket.destroy();return;}
 const u=new URL(req.url,'http://127.0.0.1');const file=path.resolve(legacyPages?path.join(root,'legacy-pages'):root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
 if(req.method!=='GET'||!(pages?u.pathname.startsWith('/gen-oh/'):u.pathname.startsWith(prefix))||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
});
async function run(browserType,origin,name){
 const browser=await browserType.launch();
 try{
  // Direct/bookmarked arena navigation before any SW is installed must self-repair.
  const directContext=await browser.newContext({viewport:{width:390,height:844}});
  try{
   const direct=await directContext.newPage();
   const startupErrors=[];direct.on('pageerror',e=>{startupErrors.push(String(e));console.error('direct startup error',name,String(e));});
   await direct.goto(origin+prefix+'arena.html',{waitUntil:'domcontentloaded'});
   await direct.waitForFunction(()=>crossOriginIsolated&&typeof SharedArrayBuffer==='function'&&document.querySelectorAll('#board button').length===81&&!document.querySelector('main').hidden&&acts.length>0,{},{timeout:30000});
   assert.deepEqual(startupErrors,[]);
   assert(await direct.locator('#isolationProblem').isHidden());
   assert(await direct.evaluate(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/teacher-arena/sw.js')));
  }finally{await directContext.close();}
  // A browser that cannot install SW must show a bounded failure, not a playable board.
  const blockedContext=await browser.newContext({serviceWorkers:'block'});
  try{
   const blocked=await blockedContext.newPage();
   await blocked.goto(origin+prefix+'arena.html?repair=1');
   await blocked.locator('#isolationProblem').waitFor({state:'visible'});
   assert(await blocked.locator('main').isHidden());assert(await blocked.evaluate(()=>acts.length===0&&records.length===0&&!busy));
  }finally{await blockedContext.close();}
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
  function observe(p,dialogs,phase){
   p.on('dialog',async d=>{dialogs.push({type:d.type(),message:d.message()});await d.accept();});
   p.on('pageerror',e=>console.log('integrated-page-error',name,phase,String(e)));
  }
  const onlineDialogs=[],offlineDialogs=[];observe(page,onlineDialogs,'online');
  let migration=null;
  if(pages&&manifest.launcherCache){
   legacyPages=true;
   await page.goto(origin+'/gen-oh/test/index.html');
   await page.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/test/sw.js'));
   const oldKeys=await page.evaluate(()=>caches.keys());
   const oldCache=oldKeys.find(k=>k.startsWith('gen-oh-test-')&&!k.startsWith('gen-oh-test-launcher-'));
   assert(oldCache,'Legacy TEST cache absent');
   assert(await page.locator('#board button').count()>0,'Legacy board absent');
   await page.evaluate(async()=>{const c=await caches.open('gen-oh-migration-unrelated-sentinel');await c.put('/sentinel',new Response('keep'));});
   legacyPages=false;
   await page.goto(origin+'/gen-oh/test/index.html');
   await page.waitForURL('**/teacher-arena/arena.html',{timeout:25000});
   await page.waitForFunction(async expected=>{const keys=await caches.keys();return keys.includes(expected)&&!keys.some(k=>k.startsWith('gen-oh-test-')&&k!==expected);},manifest.launcherCache,{timeout:25000});
   assert(await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/teacher-arena/sw.js')));
   assert(await page.evaluate(async()=> (await caches.keys()).includes('gen-oh-migration-unrelated-sentinel')));
   migration={oldCache,launcherCache:manifest.launcherCache,oldCacheRemoved:true,unrelatedCachePreserved:true};
  }
  if(pages){
   await page.goto(origin+'/gen-oh/');
   assert(!(await page.evaluate(()=>crossOriginIsolated)));
   await page.goto(origin+'/gen-oh/tools/transform/');
   assert(!(await page.evaluate(()=>crossOriginIsolated)));
   await page.goto(origin+'/gen-oh/test/');
   await page.waitForURL('**/teacher-arena/arena.html',{timeout:25000});
  }else await page.goto(origin+prefix);
  await page.waitForURL('**/arena.html',{timeout:20000});
  assert(await page.evaluate(()=>crossOriginIsolated&&typeof SharedArrayBuffer==='function'));
  const loadedVersion=await page.locator('#appVersion').textContent(),loadedBuild=await page.locator('#appBuild').textContent();
  assert.match(loadedVersion,/^v\d+\.\d+\.\d+ TEST$/);assert.match(loadedBuild,/^[a-f0-9]{12}$/);
  await page.locator('#appInfo summary').click();
  assert(await page.locator('#checkUpdate').isVisible());
  await page.click('#checkUpdate');
  await page.waitForURL('**/arena.html',{timeout:30000});
  assert.equal(await page.locator('#appVersion').textContent(),loadedVersion);assert.equal(await page.locator('#appBuild').textContent(),loadedBuild);
  async function move(page){
   if(await page.locator('#startMatch').isVisible())await page.click('#startMatch');
   await page.locator('#board button').nth(56).click();await page.locator('#board button').nth(47).click();
   await page.waitForFunction(()=>records.length===2||document.querySelector('#status').textContent.includes('エラー'),{},{timeout:180000});
   const r=await page.evaluate(()=>({records,decision,status:document.querySelector('#status').textContent}));
   assert.equal(r.records.length,2,r.status);assert(r.decision.engine.includes('Fairy-Stockfish'));assert(r.decision.positionEvaluation?.scope==='board-only');assert(r.decision.positionEvaluation.before&&r.decision.positionEvaluation.after,JSON.stringify(r.decision.positionEvaluation));return r.decision;
  }
  async function exerciseTurns(p,expectedMode){
   for(let turn=0;turn<3;turn++){
    const before=await p.evaluate(()=>({count:records.length,ended,action:acts.find(a=>a.kind==='move')}));
    assert.equal(before.ended,null,'Unexpected early game end');assert(before.action,'No legal board move');
    const a=before.action;
    await p.locator('#board button').nth(a.src).click();
    await p.locator('#board button').nth(a.dst).click();
    if(await p.locator('#promotion').evaluate(d=>d.open))await p.locator(a.promote?'#promote':'#notPromote').click();
    await p.waitForFunction(count=>records.length>=count+2||ended!==null||document.querySelector('#status').textContent.includes('エラー'),before.count,{timeout:180000});
    const verified=await p.evaluate(()=>({count:records.length,ended,busy,turn:s.turn,history:history.length,mode:decision?.mode,engine:decision?.engine,status:document.querySelector('#status').textContent}));
    assert.equal(verified.count,before.count+2,verified.status);assert.equal(verified.history,verified.count+1);assert.equal(verified.turn,1);assert.equal(verified.busy,false);assert.equal(verified.mode,expectedMode);assert(verified.engine.includes('Fairy-Stockfish'));
    if(expectedMode==='normal'){const d=await p.evaluate(()=>decision);assert.equal(d.strengthLevel,4);assert.equal(d.search.skill,0);assert.equal(d.search.budgetMs,300);}
    if(expectedMode==='normal'){
     const check=await p.evaluate(async()=>{
      const pos='position sfen '+sfen(history[0])+' moves '+records.map(r=>GenOhFairy.usi(r.action)).join(' ');
      const lines=await fairy.send([pos,'d','isready'],/^readyok\s*$/);
      return {actual:lines.find(l=>l.startsWith('Sfen:'))?.slice(5).trim(),expected:sfen(s),last:GenOhFairy.usi(records.at(-1).action),candidate:GenOhFairy.usi(decision.action)};
     });
     assert.equal(check.last,check.candidate);assert(check.actual,'Engine SFEN missing');
     const key=x=>{const [b,t,h]=x.split(/\s+/);return JSON.stringify([b,t,[...h.matchAll(/(\d*)([PLNSGBRplnsgbr])/g)].map(m=>[m[2],Number(m[1]||1)]).sort()]);};
     assert.equal(key(check.actual),key(check.expected),'Engine replay differs from app position');
    }
   }
   const before=await p.evaluate(()=>({count:records.length,previous:JSON.stringify(history.at(-3))}));
   await p.click('#undo');
   assert(await p.evaluate(({count,previous})=>records.length===count-2&&JSON.stringify(s)===previous&&!busy,before),'Undo did not restore prior position');
   await p.click('#endTab');await p.click('#restart');
   assert(await p.locator('#setupScreen').isVisible());
   await p.waitForFunction(()=>records.length===0&&history.length===1&&decision===null&&!busy&&s.turn===1);
   return {additionalCpuTurns:3,undo:true,restart:true};
  }
  assert(await page.evaluate(()=>mode==='genoh'&&rules.max===100&&rules.recovery===3&&rules.initial===0&&rules.cost===40&&rules.mpValue===4&&s.mp[0]===3));
  assert(await page.locator('#setupScreen').isVisible());await page.click('#startMatch');
  for(const [width,height] of [[320,568],[390,664],[430,844]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>fitBoard());
   const layout=await page.evaluate(()=>{
    const screen=document.querySelector('#matchScreen'),b=document.querySelector('#board'),root=document.documentElement,rect=screen.getBoundingClientRect();
    const children=Array.from(screen.children).filter(el=>getComputedStyle(el).display!=='none').map(el=>{const r=el.getBoundingClientRect();return {name:el.id||el.className,top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,width:r.width};});
    return {viewport:[innerWidth,innerHeight],document:[root.scrollWidth,root.scrollHeight],screen:[screen.clientWidth,screen.clientHeight,screen.scrollWidth,screen.scrollHeight],board:[b.getBoundingClientRect().width,b.getBoundingClientRect().height],cells:b.children.length,mp:document.querySelector('#human [role=meter]').getAttribute('aria-valuenow'),children,inside:children.every(r=>r.top>=rect.top-1&&r.bottom<=rect.bottom+1&&r.left>=rect.left-1&&r.right<=rect.right+1)};
   });
   console.log('match-layout',name,JSON.stringify(layout));
   assert(layout.document[0]<=width&&layout.document[1]<=height&&layout.screen[2]<=layout.screen[0]+1&&layout.screen[3]<=layout.screen[1]+1&&layout.board[0]>200&&Math.abs(layout.board[0]-layout.board[1])<2&&layout.cells===81&&layout.mp==='3'&&layout.inside,JSON.stringify(layout));
  }
  await page.setViewportSize({width:390,height:844});
  assert(await page.locator('#magic').isDisabled());
  await page.click('#endTab');await page.click('#restart');
  await page.selectOption('#mode','genoh_magic');
  assert(await page.evaluate(()=>mode==='genoh_magic'&&rules.max===100&&rules.recovery===10&&s.mp[0]===10));
  await page.locator('#settings summary').click();await page.fill('#max','120');await page.fill('#recovery','12');await page.click('#apply');
  await page.selectOption('#mode','genoh');assert(await page.evaluate(()=>rules.max===100&&rules.recovery===3));
  await page.selectOption('#mode','genoh_magic');assert(await page.evaluate(()=>rules.max===120&&rules.recovery===12));
  await page.selectOption('#mode','normal');
  assert(await page.evaluate(()=>rules.max===0&&s.mp.every(n=>n===0)&&document.querySelector('#magic').hidden));
  assert.equal(await page.locator('#human [role=meter]').count(),0);
  assert(await page.locator('#magic').isHidden());
  assert.equal(await page.locator('#depth').inputValue(),'12');
  const normal=await move(page);assert.equal(normal.mode,'normal');assert.equal(normal.magicEvaluated,0);assert.equal(normal.nodes,1);assert(normal.alternatives.length>=1);
  assert.equal(normal.strengthLevel,12);assert.equal(normal.search.budgetMs,6000);assert.equal(normal.search.skill,20);assert.equal(normal.search.hashMiB,1);assert.equal(normal.search.multiPV,1);assert(normal.search.depth>0&&normal.search.nodes>0);
  await page.click('#thinkingTab');assert((await page.locator('#decision').textContent()).includes('着手後'));await page.locator('#thinkingDialog form button').click();
  await page.click('#recordTab');assert.equal(await page.locator('#log li').count(),2);await page.locator('#recordDialog form button').click();
  await page.click('#endTab');await page.click('#restart');await page.selectOption('#depth','4');await page.click('#startMatch');
  assert.equal(await page.evaluate(()=>rules.depth),4);
  const normalRegression=await exerciseTurns(page,'normal');
  await page.selectOption('#mode','chess');await page.selectOption('#depth','4');
  assert(await page.evaluate(()=>mode==='chess'&&acts.length===20&&board.children.length===64&&$('magic').hidden&&$('settings').hidden&&document.querySelectorAll('.hands').length===0));
  await page.click('#startMatch');
  for(let turn=0;turn<3;turn++){
   const before=await page.evaluate(()=>({count:records.length,a:acts.find(a=>a.kind==='move'&&!a.promotion)}));
   await page.locator('#board button').nth(before.a.src).click();await page.locator('#board button').nth(before.a.dst).click();
   await page.waitForFunction(n=>records.length>=n+2||ended!==null||$('status').textContent.includes('エラー'),before.count,{timeout:90000});
   const check=await page.evaluate(()=>({count:records.length,status:$('status').textContent,mode:decision?.mode,eval:decision?.positionEvaluation,engine:fairy?.variant}));
   assert.equal(check.count,before.count+2,check.status);assert.equal(check.mode,'chess');assert.equal(check.engine,'chess');assert(check.eval.before&&check.eval.after,JSON.stringify(check.eval));
  }
  await page.click('#undo');assert(await page.evaluate(()=>records.length===4&&s.turn===1));
  await page.click('#endTab');await page.click('#restart');await page.selectOption('#mode','normal');assert(await page.evaluate(()=>acts.length===30&&board.children.length===81));

  await move(page);
  await page.click('#endTab');await page.click('#restart');await page.selectOption('#mode','genoh');
  await page.waitForFunction(()=>mode==='genoh'&&records.length===0&&rules.max>0&&!document.querySelector('#magic').hidden);
  assert(onlineDialogs.some(d=>d.type==='confirm'&&d.message.includes('設定画面')),'Online mode confirmation missing');
  await page.locator('#settings summary').click();
  await page.fill('#initial','40');await page.selectOption('#depth','4');await page.click('#apply');
  await page.click('#startMatch');assert(await page.locator('#magic').isEnabled());
  await page.click('#magic');
  assert((await page.locator('#board .magic').count())>0);
  await page.click('#magic');
  assert.equal(await page.locator('#board .magic').count(),0);
  const genoh=await move(page);assert.equal(genoh.mode,'genoh');assert(genoh.magicEvaluated>0&&genoh.nodes>1);
  for(const row of genoh.allCandidates.filter(x=>x.kind==='magic'))assert(Math.abs(row.branches.reduce((n,x)=>n+x.probability,0)-1)<1e-9);
  const genohRegression=await exerciseTurns(page,'genoh');
  await page.click('#startMatch');await page.click('#endTab');await page.click('#resign');assert(await page.evaluate(()=>ended===-1&&resigned&&records.length===0&&!busy));await page.click('#endTab');await page.click('#restart');
  assert((await page.request.get(origin+prefix+'Copying.txt')).ok());
  const notices=await page.request.get(origin+prefix+'NOTICES.html');assert(notices.ok());const noticeText=await notices.text();assert(noticeText.includes(manifest.sourceBundle));
  if(manifest.publicReleaseApproved){assert(noticeText.includes('GPL-3.0-only'));assert(!noticeText.includes('未承認'));assert((await page.request.get(origin+prefix+'INTEGRATED-LICENSE.txt')).ok());assert((await page.request.get(origin+prefix+'package-provenance.json')).ok());}
  for(const [name,hash] of [[manifest.sourceBundle,manifest.sourceBundleSha256],[manifest.sourceName,manifest.sourceSha256]]){
   const response=await page.request.get(origin+prefix+name);assert(response.ok(),name);
   assert.equal(require('node:crypto').createHash('sha256').update(await response.body()).digest('hex'),hash,name);
  }
  const sums=await page.request.get(origin+prefix+'SHA256SUMS.txt');assert(sums.ok());
  const entries=(await sums.text()).trim().split('\n').map(line=>line.split('  '));
  assert(entries.some(([,name])=>name==='stockfish.wasm'));
  for(const [hash,name] of entries){
   const response=await page.request.get(origin+prefix+name);assert(response.ok(),name);
   assert.equal(require('node:crypto').createHash('sha256').update(await response.body()).digest('hex'),hash,name);
  }
  const cached=await page.evaluate(async()=>{const key=(await caches.keys()).find(k=>k.startsWith('gen-oh-fairy-primary-'));return key?(await (await caches.open(key)).keys()).map(r=>new URL(r.url).pathname.split('/').pop()):[];});
  for(const asset of ['index.html','arena.html','stockfish.js','stockfish.wasm','stockfish.worker.js','teacher-client.js'])assert(cached.includes(asset),'Missing cached asset: '+asset);
  await page.close();assert.equal(context.pages().length,0);
  blockNetwork=true;blockedRequests=0;
  let offlineNormal,offlineGenoh,networkRequests;
  try{
   if(name==='chromium')await context.setOffline(true);
   const offline=await context.newPage();observe(offline,offlineDialogs,'offline');
   await offline.goto(origin+(migration?'/gen-oh/test/index.html':prefix+'index.html'),{waitUntil:'domcontentloaded',timeout:20000});
   await offline.waitForURL('**/arena.html',{timeout:20000});
   await offline.waitForFunction(()=>crossOriginIsolated&&typeof SharedArrayBuffer==='function');
   assert.equal(await offline.locator('#appVersion').textContent(),loadedVersion);assert.equal(await offline.locator('#appBuild').textContent(),loadedBuild);
   await offline.selectOption('#mode','normal');await offline.selectOption('#depth','6');offlineNormal=await move(offline);assert.equal(offlineNormal.search.skill,5);assert.equal(offlineNormal.search.budgetMs,700);
   assert.equal(offlineNormal.mode,'normal');assert.equal(offlineNormal.magicEvaluated,0);
   await offline.click('#endTab');await offline.click('#restart');await offline.selectOption('#mode','genoh');
   await offline.waitForFunction(()=>mode==='genoh'&&records.length===0&&rules.max>0&&!document.querySelector('#magic').hidden);
   assert(offlineDialogs.some(d=>d.type==='confirm'&&d.message.includes('設定画面')),'Offline mode confirmation missing');
   await offline.locator('#settings summary').click();await offline.fill('#initial','40');await offline.selectOption('#depth','4');await offline.click('#apply');
   offlineGenoh=await move(offline);assert.equal(offlineGenoh.mode,'genoh');assert(offlineGenoh.magicEvaluated>0);
   networkRequests=blockedRequests;
  }finally{blockNetwork=false;if(name==='chromium')await context.setOffline(false);}
  return {directArenaRepair:true,isolationFailureBlocksGame:true,normalRegression,genohRegression,migration,offlineEntry:migration?'existing-test-start-url':'child-index',pagesDryRun:pages,engineOrigin:manifest.engineOrigin||'npm',originUnavailable:true,browserOfflineEmulation:name==='chromium',offlineNormalMove:offlineNormal.action,offlineGenohMove:offlineGenoh.action,offlineMagicCalls:offlineGenoh.nodes,onlineDialogs,offlineDialogs,blockedNetworkRequests:networkRequests,cachedAssets:cached.length,pass:true,normalCalls:normal.nodes,normalMove:normal.action,normalMaxSearch:normal.search,preMatchSetup:true,offlineStrength:offlineNormal.search,magicActions:genoh.magicEvaluated,magicCalls:genoh.nodes,genohMove:genoh.action,genohMs:genoh.ms,sourceArchivesVerified:true,verifiedRebuiltFiles:manifest.verifiedRebuiltFiles};
 }finally{blockNetwork=false;legacyPages=false;await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,report={};
 try{for(const [name,b] of [['chromium',chromium],['webkit',webkit]]){try{report[name]=await run(b,origin,name);}catch(e){report[name]={pass:false,error:String(e),stack:e.stack};}console.log('integrated-test',name,JSON.stringify(report[name]));}}
 finally{server.close();fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');if(process.argv[4]!=='--keep')fs.rmSync(root,{recursive:true,force:true});}
 if(!Object.values(report).every(x=>x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
