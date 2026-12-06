// Compare fixed-depth candidate analyses; not a claim of binary equivalence.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {Fairy}=require('../shogi/fairy.cjs');
const {initial,fromSfen,legal,advance,usi,sfen}=require('../shogi/engine.cjs');
const fixtures=require('../shogi/budget-positions.json');
const [native,packageDir,output]=process.argv.slice(2);
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const teacherSha='41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
assert.equal(sha(native),teacherSha);
const pkg=JSON.parse(fs.readFileSync(path.join(packageDir,'package.json'),'utf8'));
assert.equal(pkg.version,'1.1.12');
const packageFiles=Object.fromEntries(['stockfish.js','stockfish.wasm','stockfish.worker.js','Copying.txt','AUTHORS'].map(name=>[name,{sha256:sha(path.join(packageDir,name)),bytes:fs.statSync(path.join(packageDir,name)).size}]));
const port=18767,origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[require.resolve('./arena-server.cjs'),packageDir,String(port)],{stdio:['ignore','pipe','inherit']});
const report={settings:{depth:8,lines:3,threads:1,hashMiB:1,nnue:false,nativeSha:teacherSha,wasmVersion:pkg.version,wasmCommit:'b2e693ef1e111233ce3fb40685921708b3276ed6',packageFiles},rows:[]};
async function ready(){for(let i=0;i<100;i++){if(server.exitCode!==null)throw Error('server exited');try{if((await fetch(origin)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('startup timeout');}
function verify(state,result,count){
 assert.equal(result.candidates.length,count);
 assert(Number.isInteger(result.depth)&&result.depth>0&&result.depth<=8);
 for(const c of result.candidates){
  assert.equal(c.move,c.pv[0]);let cursor=state;
  for(const move of c.pv){const a=legal(cursor).find(a=>usi(a)===move);assert(a,'illegal PV '+move);cursor=advance(cursor,a);}
 }
}
function summarize(rows){
 const valid=rows.filter(r=>r.native&&r.wasm),numeric=valid.filter(r=>r.native.candidates[0].evaluation.type==='cp'&&r.wasm.candidates[0].evaluation.type==='cp');
 const delta=numeric.map(r=>Math.abs(r.native.candidates[0].evaluation.value-r.wasm.candidates[0].evaluation.value));
 return {total:rows.length,compared:valid.length,errors:rows.length-valid.length,
  top1Agreement:valid.filter(r=>r.native.candidates[0].move===r.wasm.candidates[0].move).length,
  nativeTop1InWasmTop3:valid.filter(r=>r.wasm.candidates.some(c=>c.move===r.native.candidates[0].move)).length,
  exactCandidateOrder:valid.filter(r=>JSON.stringify(r.native.candidates.map(c=>c.move))===JSON.stringify(r.wasm.candidates.map(c=>c.move))).length,
  bothDepth8:valid.filter(r=>r.native.depth===8&&r.wasm.depth===8).length,
  numericTopScorePairs:numeric.length,meanAbsoluteTopScoreDifferenceCp:delta.length?delta.reduce((a,b)=>a+b,0)/delta.length:null,maxAbsoluteTopScoreDifferenceCp:delta.length?Math.max(...delta):null,
  exactTopScorePairs:numeric.filter((r,i)=>delta[i]===0).length,
  mateTypeAgreement:valid.filter(r=>r.native.candidates[0].evaluation.type===r.wasm.candidates[0].evaluation.type).length};
}
(async()=>{
 let browser,fairy;
 try{
  await ready();fairy=new Fairy(fs.realpathSync(native));await fairy.setup();
  browser=await chromium.launch();const page=await browser.newPage();await page.goto(origin);
  await page.evaluate(()=>{window.compareTeacher=new BrowserTeacher(()=>Stockfish());});
  const selected=Array.from({length:24},(_,i)=>Math.floor(i*fixtures.positions.length/24));
  const cases=[{id:'initial',sfen:sfen(initial())},...selected.map(i=>({id:'fixed-'+i,sfen:fixtures.positions[i]}))];
  for(const item of cases){
   const row={...item};
   try{
    const state=fromSfen(item.sfen);const own=legal(state).map(usi);
    const nativeLegal=await fairy.legal('position sfen '+item.sfen);
    const moves=own.filter(m=>nativeLegal.includes(m));
    row.legalCounts={own:own.length,native:nativeLegal.length,intersection:moves.length};
    if(!moves.length)throw Error('No shared legal move');
    const count=Math.min(3,moves.length);
    const nativeResult=await fairy.candidates('position sfen '+item.sfen,8,state.turn,moves,count);
    const wasmResult=await page.evaluate(args=>window.compareTeacher.candidates(args.sfen,args.turn,args.moves),{sfen:item.sfen,turn:state.turn,moves});
    verify(state,nativeResult,count);verify(state,wasmResult,count);
    row.native=nativeResult;row.wasm=wasmResult;
   }catch(e){row.error=String(e.message||e);}
   report.rows.push(row);
   console.log('compare-position',JSON.stringify({id:row.id,native:row.native?.candidates[0],wasm:row.wasm?.candidates[0],error:row.error}));
  }
  await page.evaluate(()=>window.compareTeacher.close());
 }catch(e){report.error=String(e.message||e);}
 finally{fairy?.close();await browser?.close();server.kill();report.summary=summarize(report.rows);fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log('teacher-comparison',JSON.stringify(report.summary));console.log('teacher-package',JSON.stringify(report.settings));}
 if(report.error||report.rows.length!==25||report.summary.errors)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
