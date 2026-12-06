// Standalone browser experiment. Never served by GEN-OH Pages.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const dir=path.resolve(process.argv[2]),fixtures=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const files=['stockfish.js','stockfish.wasm','stockfish.worker.js'];
const sizes=Object.fromEntries(files.map(f=>[f,fs.statSync(path.join(dir,f)).size]));
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');const isolated=url.pathname.startsWith('/isolated/');
 if(isolated){res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');}
 const name=url.pathname.split('/').pop();
 if(files.includes(name)){
  res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript');
  fs.createReadStream(path.join(dir,name)).pipe(res);
 }else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Research only</title><script src="stockfish.js"></script>');}
});
async function probe(browserType,isolated){
 const browser=await browserType.launch({headless:true});
 try{
 const page=await browser.newPage();page.on('pageerror',e=>console.log('page error',String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port+'/'+(isolated?'isolated':'plain')+'/');
 return await page.evaluate(async({fixtures})=>{
  const env={isolated:crossOriginIsolated,sharedArrayBuffer:typeof SharedArrayBuffer,wasm:typeof WebAssembly};
  let engine;
  const timeout=(p,ms=15000)=>{let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms);})]).finally(()=>clearTimeout(timer));};
  try{
   const t=performance.now();
   engine=await timeout(Stockfish());
   const lines=[];let waiter=null;
   engine.addMessageListener(line=>{for(const l of String(line).split('\n')){lines.push(l);if(waiter&&waiter.pattern.test(l)){const w=waiter;waiter=null;w.resolve();}}});
   async function send(commands,pattern){
    lines.length=0;
    const promise=new Promise(resolve=>{waiter={pattern,resolve};});
    for(const c of commands)engine.postMessage(c);
    await timeout(promise);return lines.join('\n');
   }
   const hello=await send(['usi'],/^usiok\s*$/);
   await send(['setoption name Use NNUE value false','setoption name Threads value 1','setoption name Hash value 16','isready'],/^readyok\s*$/);
   const startupMs=performance.now()-t;
   function key(sfen){const [board,turn,hand]=sfen.trim().split(/\s+/);const pieces={};for(const m of hand.matchAll(/(\d*)([PLNSGBRplnsgbr])/g))pieces[m[2]]=Number(m[1]||1);return JSON.stringify([board,turn,Object.entries(pieces).sort()]);}
   const result=[];const start=performance.now();
   for(const f of fixtures){
    const begin=performance.now();
    const out=await send(['position sfen '+f.sfen,'d','eval','isready'],/^readyok\s*$/);
    const s=out.match(/^Sfen:\s*(.+)$/m);
    const v=out.match(/Final evaluation\s+([+-]?\d+(?:\.\d+)?)\s+\(white side\)/);
    const inCheck=out.includes('Final evaluation: none (in check)');
    const score=v?Math.round(Number(v[1])*100):null;
    const pass=!!s&&key(s[1])===key(f.sfen)&&(f.inCheck?inCheck:score!==null);
    result.push({name:f.name,pass,score,ms:performance.now()-begin,...(!pass?{output:out.slice(-1500)}:{})});
   }
   const byName=Object.fromEntries(result.map(r=>[r.name,r]));
   return {...env,status:'evaluated',engine:hello.split('\n').find(s=>s.startsWith('id name')),startupMs,batchMs:performance.now()-start,total:result.length,passed:result.filter(r=>r.pass).length,rookOverPawn:byName.rook.score>byName.pawn.score,results:result};
  }catch(e){return {...env,status:'unavailable',error:String(e)};}
  finally{try{engine?.terminate();}catch(e){}}
 },{fixtures});
 }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const report={package:'fairy-stockfish-nnue.wasm@1.1.12',sizes,tests:{}};
 try{
  for(const [name,b] of [['chromium',chromium],['webkit',webkit]])for(const isolated of [false,true]){
   const id=name+'-'+(isolated?'isolated':'plain');
   try{report.tests[id]=await probe(b,isolated);}catch(e){report.tests[id]={status:'harness-error',error:String(e)};}
   const {results,...summary}=report.tests[id];console.log(id,JSON.stringify(summary));
  }
 }finally{server.close();fs.writeFileSync(process.argv[4],JSON.stringify(report,null,2)+'\n');}
 // Diagnostic: failures are recorded, not mislabeled as passing.
 const usable=Object.values(report.tests).some(t=>t.status==='evaluated'&&t.total===t.passed&&t.rookOverPawn);
 if(!usable)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1);});
