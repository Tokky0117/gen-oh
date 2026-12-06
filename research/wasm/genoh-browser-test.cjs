const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const manifest=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),output=process.argv[3],root=manifest.root;
assert.equal(manifest.mode,'integrated');assert.equal(manifest.publicReleaseApproved,false);assert(manifest.sourceCandidateRebuild&&manifest.verifiedRebuiltFiles>=10);
const prefix='/test/teacher-arena/',types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
 if(req.method!=='GET'||!u.pathname.startsWith(prefix)||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
});
async function run(browserType,origin){
 const browser=await browserType.launch();
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
  page.on('dialog',d=>d.accept());
  page.on('pageerror',e=>console.log('integrated-page-error',String(e)));
  await page.goto(origin+prefix);await page.waitForURL('**/arena.html',{timeout:20000});
  assert(await page.evaluate(()=>crossOriginIsolated&&typeof SharedArrayBuffer==='function'));
  async function move(){
   await page.locator('#board button').nth(56).click();await page.locator('#board button').nth(47).click();
   await page.waitForFunction(()=>records.length===2||document.querySelector('#status').textContent.includes('エラー'),{},{timeout:180000});
   const r=await page.evaluate(()=>({records,decision,status:document.querySelector('#status').textContent}));
   assert.equal(r.records.length,2,r.status);assert(r.decision.engine.includes('Fairy-Stockfish'));return r.decision;
  }
  await page.selectOption('#mode','normal');
  assert(await page.evaluate(()=>rules.max===0&&s.mp.every(n=>n===0)&&document.querySelector('#magic').hidden));
  const normal=await move();assert.equal(normal.mode,'normal');assert.equal(normal.magicEvaluated,0);assert.equal(normal.nodes,1);assert(normal.alternatives.length===3);
  await page.selectOption('#mode','genoh');
  await page.locator('#settings summary').click();
  await page.fill('#cost','1');await page.selectOption('#depth','4');await page.click('#apply');
  const genoh=await move();assert.equal(genoh.mode,'genoh');assert(genoh.magicEvaluated>0&&genoh.nodes>1);
  for(const row of genoh.allCandidates.filter(x=>x.kind==='magic'))assert(Math.abs(row.branches.reduce((n,x)=>n+x.probability,0)-1)<1e-9);
  assert((await page.request.get(origin+prefix+'Copying.txt')).ok());
  const notices=await page.request.get(origin+prefix+'NOTICES.html');assert(notices.ok());assert((await notices.text()).includes(manifest.sourceBundle));
  for(const [name,hash] of [[manifest.sourceBundle,manifest.sourceBundleSha256],[manifest.sourceName,manifest.sourceSha256]]){
   const response=await page.request.get(origin+prefix+name);assert(response.ok(),name);
   assert.equal(require('node:crypto').createHash('sha256').update(await response.body()).digest('hex'),hash,name);
  }
  const sums=await page.request.get(origin+prefix+'SHA256SUMS.txt');assert(sums.ok());assert((await sums.text()).includes('stockfish.wasm'));
  return {pass:true,normalCalls:normal.nodes,normalMove:normal.action,magicActions:genoh.magicEvaluated,magicCalls:genoh.nodes,genohMove:genoh.action,genohMs:genoh.ms,sourceArchivesVerified:true,verifiedRebuiltFiles:manifest.verifiedRebuiltFiles};
 }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,report={};
 try{for(const [name,b] of [['chromium',chromium],['webkit',webkit]]){try{report[name]=await run(b,origin);}catch(e){report[name]={pass:false,error:String(e)};}console.log('integrated-test',name,JSON.stringify(report[name]));}}
 finally{server.close();fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');fs.rmSync(root,{recursive:true,force:true});}
 if(!Object.values(report).every(x=>x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
