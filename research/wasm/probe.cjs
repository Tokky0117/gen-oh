// Standalone browser experiment. Never served by GEN-OH Pages.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const sw=fs.readFileSync(path.join(__dirname,'isolation/sw.js'),'utf8');
const dir=path.resolve(process.argv[2]),fixtures=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const files=['stockfish.js','stockfish.wasm','stockfish.worker.js'];
const sizes=Object.fromEntries(files.map(f=>[f,fs.statSync(path.join(dir,f)).size]));
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');const isolated=url.pathname.startsWith('/isolated/');
 if(isolated){res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');}
 const name=url.pathname.split('/').pop();
 if(url.pathname==='/sw/sw.js'){res.setHeader('Content-Type','text/javascript');return res.end(sw);}
 if(files.includes(name)){
  res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript');
  fs.createReadStream(path.join(dir,name)).pipe(res);
 }else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Research only</title><script src="stockfish.js"></script>');}
});
async function probe(browserType,mode){
 const browser=await browserType.launch({headless:true});
 try{
 const page=await browser.newPage();page.on('pageerror',e=>console.log('page error',String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port+'/'+mode+'/');
 if(mode==='sw'){
  await page.evaluate(async()=>{
   const expected=new URL('sw.js',location.href).href;
   await navigator.serviceWorker.register('./sw.js',{scope:'./'});
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Service Worker control timeout')),10000);
    const check=()=>{if(navigator.serviceWorker.controller?.scriptURL===expected){clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',check);resolve();}};
    navigator.serviceWorker.addEventListener('controllerchange',check);check();
   });
  });
  await page.reload();
 }
 return await page.evaluate(async({fixtures})=>{
  const env={isolated:crossOriginIsolated,sharedArrayBuffer:typeof SharedArrayBuffer,wasm:typeof WebAssembly};
  let engine,stage='startup',lastOutput=[],staticResult;
  const timeout=(p,ms=15000)=>{let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms);})]).finally(()=>clearTimeout(timer));};
  try{
   const t=performance.now();
   engine=await timeout(Stockfish());
   const lines=[];let waiter=null;
   engine.addMessageListener(line=>{for(const l of String(line).split('\n')){lines.push(l);if(waiter&&waiter.pattern.test(l)){const w=waiter;waiter=null;w.resolve();}}});
   async function send(commands,pattern){
    lines.length=0;lastOutput=lines;
    const promise=new Promise(resolve=>{waiter={pattern,resolve};});
    for(const c of commands)engine.postMessage(c);
    await timeout(promise);return lines.join('\n');
   }
   stage='usi handshake';
   const hello=await send(['usi'],/^usiok\s*$/);
   stage='engine configuration';
   await send(['setoption name UCI_Variant value shogi','setoption name Use NNUE value false','setoption name Threads value 1','setoption name Hash value 1','isready'],/^readyok\s*$/);
   const startupMs=performance.now()-t;
   function key(sfen){const [board,turn,hand]=sfen.trim().split(/\s+/);const pieces={};for(const m of hand.matchAll(/(\d*)([PLNSGBRplnsgbr])/g))pieces[m[2]]=Number(m[1]||1);return JSON.stringify([board,turn,Object.entries(pieces).sort()]);}
   const result=[];const start=performance.now();
   for(const f of fixtures){
    stage='static evaluation: '+f.name;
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
   staticResult={engine:hello.split('\n').find(s=>s.startsWith('id name')),startupMs,batchMs:performance.now()-start,total:result.length,passed:result.filter(r=>r.pass).length,rookOverPawn:byName.rook.score>byName.pawn.score,results:result};
   stage='MultiPV configuration';
   const startSfen='lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
   await send(['setoption name MultiPV value 3','isready'],/^readyok\s*$/);
   stage='depth 8 MultiPV search';
   const search=await send(['position sfen '+startSfen,'go depth 8'],/^bestmove /);
   const groups={};for(const line of search.split('\n')){const m=line.match(/^info depth (\d+).*?\bmultipv (\d+) score (cp|mate) ([+-]?\d+) (?!lowerbound|upperbound).*?\bpv (.+)$/);if(m){const group=groups[m[1]]??={};group[m[2]]={type:m[3],value:Number(m[4]),pv:m[5].trim().split(/\s+/)};}}
   const depth=Object.keys(groups).map(Number).sort((a,b)=>b-a).find(d=>Object.keys(groups[d]).length===3);
   const candidates=depth?Object.values(groups[depth]):[];
   const bestmove=search.match(/^bestmove (\S+)/m)?.[1];
   return {...env,status:'evaluated',engine:hello.split('\n').find(s=>s.startsWith('id name')),startupMs,batchMs:performance.now()-start,total:result.length,passed:result.filter(r=>r.pass).length,rookOverPawn:byName.rook.score>byName.pawn.score,bestmove,depth,candidates,results:result};
  }catch(e){return {...env,status:'unavailable',stage,error:String(e),...(staticResult?{staticResult}:{}),lastOutput:lastOutput.slice(-12)};}
  finally{try{engine?.terminate();}catch(e){}}
 },{fixtures});
 }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const report={package:'fairy-stockfish-nnue.wasm@1.1.12',sizes,tests:{}};
 try{
  for(const [name,b] of [['chromium',chromium],['webkit',webkit]])for(const mode of ['plain','isolated','sw']){
   const id=name+'-'+mode;
   try{report.tests[id]=await probe(b,mode);}catch(e){report.tests[id]={status:'harness-error',error:String(e)};}
   const {results,...summary}=report.tests[id];console.log(id,JSON.stringify(summary));
  }
 }finally{server.close();fs.writeFileSync(process.argv[4],JSON.stringify(report,null,2)+'\n');}
 // Diagnostic: failures are recorded, not mislabeled as passing.
 const {initial,legal,advance,usi}=require('../shogi/engine.cjs');
 for(const t of Object.values(report.tests)){
  if(t.status!=='evaluated')continue;
  t.legalBestmove=legal(initial()).some(a=>usi(a)===t.bestmove);
  t.legalCandidates=t.candidates?.length===3&&t.candidates.every(c=>{let state=initial();return c.pv.every(move=>{const a=legal(state).find(a=>usi(a)===move);if(!a)return false;state=advance(state,a);return true;});});
  console.log('legality',JSON.stringify({engine:t.engine,legalBestmove:t.legalBestmove,legalCandidates:t.legalCandidates,depth:t.depth}));
 }
 fs.writeFileSync(process.argv[4],JSON.stringify(report,null,2)+'\n');
 const usable=Object.values(report.tests).some(t=>t.status==='evaluated'&&t.total===t.passed&&t.rookOverPawn&&t.legalBestmove&&t.legalCandidates);
 if(!usable)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1);});
