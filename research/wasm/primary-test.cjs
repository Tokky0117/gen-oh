// Static hosting simulation: no server COOP/COEP headers, only scoped SW.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {initial,advance,legal,usi}=require('../shogi/engine.cjs');
const manifest=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),output=process.argv[3],root=manifest.root;
assert.equal(manifest.publicReleaseApproved,false);assert.equal(manifest.mode,'primary');
const prefix='/test/teacher-arena/';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'||(!u.pathname.startsWith(prefix)&&u.pathname!=='/test/shogi-arena.html')){res.writeHead(404);return res.end();}
 const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain','Cache-Control':'no-store'});
 fs.createReadStream(file).pipe(res);
});
const report={packageVerified:manifest.packageVerified,sourceSha256:manifest.sourceSha256,sourceBytes:manifest.sourceBytes,sourceEntryCount:manifest.sourceEntryCount,tests:{}};
async function run(browserType,origin){
 const browser=await browserType.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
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
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(()=>crossOriginIsolated&&document.querySelector('#status').textContent.includes('あなたの手番'));
  await page.selectOption('#side','-1');await page.click('#start');
  await page.waitForFunction(()=>rows.length===1&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
  const offline=await page.evaluate(()=>JSON.parse(JSON.stringify(rows[0])));
  assert.equal(offline.move,'7g7f');assert.equal(offline.evaluation.value,92);
  await page.context().setOffline(false);
  const notices=await page.request.get(origin+prefix+'NOTICES.html');assert(notices.ok());assert((await notices.text()).includes(manifest.sourceName));
  const license=await page.request.get(origin+prefix+'Copying.txt');assert(license.ok());assert((await license.text()).includes('GNU GENERAL PUBLIC LICENSE'));
  await page.goto(origin+'/test/shogi-arena.html');await page.waitForFunction(()=>document.querySelector('#model option[value=teacher]')?.disabled);
  assert(await page.evaluate(()=>!crossOriginIsolated));
  return {pass:true,teacherMove:first.move,teacherScore:first.evaluation.value,shallowMove:shallow.move,shallowDepth:shallow.depth,offlineMove:offline.move,offline:true,isolatedScope:true,notices:true,license:true};
 }finally{await browser.close();}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{for(const [name,b] of [['chromium',chromium],['webkit',webkit]]){try{report.tests[name]=await run(b,origin);}catch(e){report.tests[name]={pass:false,error:String(e)};}console.log('primary-release-test',name,JSON.stringify(report.tests[name]));}}
 finally{server.close();fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');fs.rmSync(root,{recursive:true,force:true});}
 if(!Object.values(report.tests).every(t=>t.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
