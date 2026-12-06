const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function build(teacherEnabled=false,teacherMode=teacherEnabled?'native':'none'){
  assert(['native','none','wasm'].includes(teacherMode));
  assert(teacherEnabled===(teacherMode!=='none'));
  const game=read('index.html').match(/<script\b[^>]*\bid=["']engine["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
  const serializer=read('research/pretrain/positions.cjs').match(/(const pieces = [\s\S]*?)\nfunction randomFor\(/)?.[1];
  assert(game&&serializer);
  const registry={};
  for(const [id,label,source,safety] of [
    ['1m','自作AI 100万局面・現行探索','1m',false],
    ['tactical','自作AI 100万局面・新探索（研究）','1m',false],
    ['safety','自作AI 100万局面・玉の安全性補正（未採用）','1m',true],
    ['100k','自作AI 10万局面','100k',false],
    ['10k','自作AI 1万局面','10k',false],
  ]){
    const data=read('research/pretrain/models/'+source+'.json');
    const sha256=createHash('sha256').update(data).digest('hex');
    if(source==='1m')assert.equal(sha256,require('../budget-positions.json').model_sha256);
    registry[id]={label,model:JSON.parse(data),sha256,safety};
  }
  const worker=[
    "'use strict';",game,serializer,
    'function loadEngine(require,module){\n'+read('research/shogi/engine.cjs')+'\n}',
    'function loadTactical(require,module){\n'+read('research/shogi/tactical.cjs')+'\n}',
    'function loadSafety(module){\n'+read('research/shogi/king-safety.cjs')+'\n}',
    'const modelRegistry='+JSON.stringify(registry)+';',
    'const teacherEnabled='+JSON.stringify(teacherEnabled)+';',
    'const teacherMode='+JSON.stringify(teacherMode)+';',
    read('research/shogi/arena/worker.js')
  ].join('\n');
  const safe=v=>JSON.stringify(v).replace(/</g,'\\u003c');
  const manifest=Object.fromEntries(Object.entries(registry).map(([id,{model,...spec}])=>[id,spec]));
  return read('research/shogi/arena/index.html')
    .replace('/*__WORKER_SOURCE__*/',()=>safe(worker))
    .replace('/*__REGISTRY__*/',()=>safe(manifest))
    .replace('/*__TEACHER_ENABLED__*/',()=>String(teacherEnabled))
    .replace('/*__TEACHER_MODE__*/',()=>safe(teacherMode))
    .replace('<!--__TEACHER_SCRIPTS__-->',()=>teacherMode==='wasm'?'<script src="./stockfish.js"></script><script src="./teacher-client.js"></script>':'');
}
if(require.main===module){
  const dest=process.argv[2];assert(dest,'Usage: build.cjs OUTPUT');
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,build(false));
}
module.exports={build};
