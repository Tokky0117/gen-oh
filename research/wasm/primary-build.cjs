const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function getInputs(){
 const original=read('index.html').match(/<script\b[^>]*\bid=["']engine["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
 const serializer=read('research/pretrain/positions.cjs').match(/(const pieces = [\s\S]*?)\nfunction randomFor\(/)?.[1];assert(original&&serializer);
 // Remove unused legacy evaluation and search from this generated page only.
 const game=original.replace(/const VALUES=\[[\s\S]*?(?=function label\()/, '').replace('outcomes,evaluate,choose,label','outcomes,label');
 assert(game!==original&&!game.includes('function choose(')&&!game.includes('function evaluate(')&&!game.includes('function ranked('));
 return {game,serializer,worker:read('research/wasm/primary-worker.js'),html:read('research/shogi/arena/index.html')};
}
function buildPrimary(inputs=getInputs()){
 const {game,serializer,worker:workerScript,html}=inputs;
 const worker=[game,serializer,workerScript].join('\n');
 const safe=x=>JSON.stringify(x).replace(/</g,'\\u003c');
 const replace=(s,a,b)=>{assert(s.includes(a),a);return s.replace(a,()=>b);};
 let page=html;
 for(const [a,b] of [
 ['/*__WORKER_SOURCE__*/',safe(worker)],['/*__REGISTRY__*/','{}'],['/*__TEACHER_ENABLED__*/','true'],['/*__TEACHER_MODE__*/','"wasm"'],
 ['<!--__TEACHER_SCRIPTS__-->','<script src="./stockfish.js"></script><script src="./teacher-client.js"></script>'],
 ['<h1>幻王 通常将棋 AI対戦研究</h1>','<h1>幻王 通常将棋・Fairy-Stockfish</h1><p><a href="./NOTICES.html">外部AI・ライセンス</a></p>'],
 ['魔法・MPなし。CPUを選び、先手・後手で対局できます。','魔法・MPなし。Fairy-Stockfish専用。先手・後手で対局できます。'],
 ['<label>自作AIの思考時間 <select id="budget"><option value="500">0.5秒</option><option value="1500" selected>1.5秒</option><option value="3000">3秒</option><option value="5000">5秒</option></select></label>','<label>探索深さ <select id="budget"><option value="4">浅い (4)</option><option value="8" selected>標準 (8)</option><option value="12">深い (12)</option></select></label>'],
 ["model.value='1m';","model.value='teacher';"],
 ["model.addEventListener('change',()=>{budget.disabled=model.value==='teacher';});","model.disabled=true;"],
 ["teacherMode==='wasm'?'教師AI — Fairy-Stockfish WASM（b2e693ef・研究）'","teacherMode==='wasm'?'Fairy-Stockfish WASM 1.1.12'"],
 ["teacherMode==='wasm'?'WASM版の研究用対戦。ネイティブ教師との同等性は未確認。'","teacherMode==='wasm'?'端末内計算・NNUE無効。探索深さは難易度の目安です。'"],
 ["const result=await teacher.candidates(d.sfen,d.turn,d.legalMoves);","const result=await teacher.candidates(d.sfen,d.turn,d.legalMoves,d.depth);"],
 ["config.model==='teacher'?'教師AI'","config.model==='teacher'?'Fairy-Stockfish'"],
 ['評価値は先手有利がプラス。教師と自作AIで評価尺度は異なります。候補解析は実戦探索と異なる場合があります。','評価値は先手有利がプラス。候補と読み筋は実戦探索の結果です。'],
 ["(s.plies!==undefined?'（'+s.plies+'手）':'')","(s.plies!==undefined?'（'+s.plies+'手）':s.moves!==undefined?'（'+s.moves+'手）':'')"]
 ])page=replace(page,a,b);
 return page;
}
module.exports={buildPrimary,getInputs};
if(require.main===module){
 const dir=process.argv[2],output=process.argv[3];assert(dir&&output,'Usage: primary-build.cjs SOURCE_DIR OUTPUT');
 const inputs=Object.fromEntries([['game','rules.js'],['serializer','sfen.js'],['worker','primary-worker.js'],['html','arena-template.html']].map(([k,p])=>[k,fs.readFileSync(path.join(dir,p),'utf8')]));
 fs.writeFileSync(output,buildPrimary(inputs));
}
