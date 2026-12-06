const assert=require('node:assert/strict'),test=require('node:test');
const {parse}=require('./teacher-client.js');
const lines=['info depth 8 seldepth 9 multipv 1 score cp 92 nodes 100 pv 7g7f 3c3d','info depth 8 multipv 2 score cp 30 pv 2h6h','info depth 8 multipv 3 score mate -3 pv 6i7h','bestmove 7g7f'];
test('complete candidate group, score orientation and mate',()=>{
 const result=parse(lines,-1,3,['7g7f','2h6h','6i7h']);
 assert.equal(result.depth,8);assert.equal(result.candidates[0].evaluation.value,-92);
 assert.deepEqual(result.candidates[2].evaluation,{type:'mate',winner:'sente',moves:3});
 assert.throws(()=>parse(lines,1,3,['7g7f','2h6h']));
 assert.throws(()=>parse([...lines.slice(0,3),'bestmove 2h6h'],1,3,['7g7f','2h6h','6i7h']));
});
