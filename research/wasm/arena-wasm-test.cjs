// Actual browser WASM teacher; never deployed to Pages.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {spawn}=require('node:child_process');
const {initial,legal,advance,usi}=require('../shogi/engine.cjs');
const {chromium,webkit}=require('playwright');
const executable=process.argv[2],output=process.argv[3];
const port=18766,origin='http://127.0.0.1:'+port;
const child=spawn(process.execPath,[require.resolve('./arena-server.cjs'),executable,String(port)],{stdio:['ignore','pipe','inherit']});
const report={tests:{}};
async function ready(){for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error('Bridge exited');try{if((await fetch(origin)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Bridge startup timeout');}
async function run(browserType){
 const browser=await browserType.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(origin);
  assert(await page.evaluate(()=>crossOriginIsolated));
  await page.selectOption('#model','teacher');await page.selectOption('#side','-1');await page.click('#start');
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('あなたの手番')&&document.querySelector('#history').textContent.trim()!=='',{},{timeout:65000});
  const first=await page.evaluate(()=>({rows:JSON.parse(JSON.stringify(rows)),state:JSON.parse(JSON.stringify(state)),actions:JSON.parse(JSON.stringify(actions))}));
  assert.equal(first.rows.length,1);assert.equal(first.rows[0].actor,'cpu');assert.equal(first.rows[0].candidates.length,3);
  assert(first.rows[0].analysisLabel.includes('WASM'));
  assert.equal(first.rows[0].move,'7g7f');
  assert.equal(first.rows[0].evaluation.value,92);
  // Choose a legal non-promoting ordinary response and drive the actual board UI.
  const reply=first.actions.find(a=>a.kind==='move'&&!a.promote&&!first.actions.some(b=>b.kind==='move'&&b.src===a.src&&b.dst===a.dst&&b.promote));
  assert(reply);
  const cells=page.locator('#board button');
  await cells.nth(80-reply.src).click();await cells.nth(80-reply.dst).click();
  await page.waitForFunction(()=>rows.length===3&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
  const rows=await page.evaluate(()=>JSON.parse(JSON.stringify(window.eval('rows'))));
  let state=initial();
  for(const row of rows){
    const a=legal(state).find(a=>usi(a)===row.move);assert(a,row.move);
    if(row.actor==='cpu'){
      assert.equal(row.candidates.length,3);
      for(const c of row.candidates){assert.equal(c.pv[0],c.move);assert(c.evaluation);let cursor=state;for(const m of c.pv){const next=legal(cursor).find(x=>usi(x)===m);assert(next,m);cursor=advance(cursor,next);}}
    }
    state=advance(state,a);
  }
  await page.selectOption('#side','1');await page.click('#start');
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('あなたの手番')&&rows.length===0);
  await cells.nth(56).click();await cells.nth(47).click();
  await page.waitForFunction(()=>rows.length===2&&document.querySelector('#status').textContent.includes('あなたの手番'),{},{timeout:65000});
  const reverse=await page.evaluate(()=>JSON.parse(JSON.stringify(window.eval('rows'))));
  assert.equal(reverse[0].move,'7g7f');assert.equal(reverse[1].actor,'cpu');assert.equal(reverse[1].candidates.length,3);
  let cursor=initial();for(const row of reverse){const a=legal(cursor).find(a=>usi(a)===row.move);assert(a);cursor=advance(cursor,a);}
  return {pass:true,moves:rows.map(r=>({actor:r.actor,move:r.move,depth:r.depth??null,candidates:r.candidates?.length??0})),reverse:reverse.map(r=>({actor:r.actor,move:r.move,depth:r.depth??null,candidates:r.candidates?.length??0}))};
 }finally{await browser.close();}
}
(async()=>{
 try{await ready();for(const [name,browser] of [['chromium',chromium],['webkit',webkit]]){try{report.tests[name]=await run(browser);}catch(error){report.tests[name]={pass:false,error:String(error)};}}}
 catch(error){report.error=String(error);}
 finally{child.kill();fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');}
 if(!Object.values(report.tests).every(t=>t.pass)||Object.keys(report.tests).length!==2)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
