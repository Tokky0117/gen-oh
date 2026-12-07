// Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only
// Compare the deployed preview against the exact build artifact, then smoke-test fresh browsers.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {chromium,webkit}=require('playwright');
const [baseArg,manifestPath,reportPath]=process.argv.slice(2);
const base=new URL(baseArg.endsWith('/')?baseArg:baseArg+'/');
assert.equal(base.protocol,'https:');assert.equal(base.hostname,'tokky0117.github.io');assert.equal(base.pathname,'/gen-oh/');
const expected=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={expected,startedAt:new Date().toISOString(),base:base.href,files:{},browsers:{},pass:false};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function get(name,digest){
 const u=new URL(name,base);assert.equal(u.origin,base.origin);assert(u.pathname.startsWith(base.pathname));
 let last;
 for(let i=0;i<8;i++){
  try{
   u.searchParams.set('verify',expected.build+'-'+i+'-'+Date.now());
   const r=await fetch(u,{cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(45000)});
   assert(r.ok,name+' HTTP '+r.status);const bytes=Buffer.from(await r.arrayBuffer());const actual=sha(bytes);
   assert.equal(actual,digest,name+' hash mismatch');
   report.files[name]={status:r.status,sha256:actual,bytes:bytes.length};return bytes;
  }catch(e){last=e;if(i<7)await delay(Math.min(30000,3000*2**i));}
 }
 throw last;
}
async function smoke(type,name){
 const browser=await type.launch();
 const errors=[];
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(new URL('test/',base).href,{waitUntil:'domcontentloaded'});
  await page.waitForURL('**/test/teacher-arena/arena.html',{timeout:60000});
  await page.waitForFunction(()=>crossOriginIsolated&&typeof SharedArrayBuffer==='function'&&typeof acts!=='undefined'&&acts.length>0&&document.querySelectorAll('#board button').length===81&&!document.querySelector('main').hidden,undefined,{timeout:60000});
  assert.equal(await page.locator('#appVersion').textContent(),expected.version);
  assert.equal(await page.locator('#appBuild').textContent(),expected.build);
  assert(await page.locator('#isolationProblem').isHidden());
  await page.selectOption('#mode','normal');await page.selectOption('#depth','4');await page.click('#startMatch');
  await page.locator('#board button').nth(56).click();await page.locator('#board button').nth(47).click();
  await page.waitForFunction(()=>records.length===2||document.querySelector('#status').textContent.includes('エラー'),undefined,{timeout:90000});
  const result=await page.evaluate(()=>({count:records.length,engine:decision?.engine,status:document.querySelector('#status').textContent,isolated:crossOriginIsolated}));
  assert.equal(result.count,2,result.status);assert(result.engine?.includes('Fairy-Stockfish'));assert.deepEqual(errors,[]);
  await page.on('dialog',d=>d.accept());await page.click('#endTab');await page.click('#restart');await page.selectOption('#mode','chess');await page.selectOption('#depth','4');await page.click('#startMatch');
  assert.equal(await page.locator('#board button').count(),64);
  await page.locator('#board button').nth(52).click();await page.locator('#board button').nth(36).click();
  await page.waitForFunction(()=>records.length===2||$('status').textContent.includes('エラー'),undefined,{timeout:90000});
  const chess=await page.evaluate(()=>({count:records.length,mode:decision?.mode,variant:fairy?.variant,status:$('status').textContent}));
  assert.equal(chess.count,2,chess.status);assert.equal(chess.mode,'chess');assert.equal(chess.variant,'chess');assert.deepEqual(errors,[]);
  report.browsers[name]={pass:true,...result,chess};await context.close();
 }catch(e){report.browsers[name]={pass:false,error:String(e),pageErrors:errors};throw e;}finally{await browser.close();}
}
(async()=>{
 try{
  assert.match(expected.version,/^v\d+\.\d+\.\d+ TEST$/);assert.match(expected.build,/^[a-f0-9]{12}$/);
  // Parent launcher first; then exact integrated files including source archives and SHA256SUMS.
  for(const [name,digest] of Object.entries(expected.files))await get(name,digest);
  await smoke(chromium,'chromium');await smoke(webkit,'webkit');
  report.pass=true;
 }catch(e){report.error=String(e);process.exitCode=1;}finally{
  report.finishedAt=new Date().toISOString();fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({pass:report.pass,version:expected.version,build:expected.build,files:Object.keys(report.files).length,browsers:report.browsers,error:report.error}));
 }
})();
