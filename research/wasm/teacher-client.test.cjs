// Regression cases for USI final decision vs interim analysis snapshots.
const assert=require('node:assert/strict'),{parse}=require('./teacher-client.js');
const line=(d,r,score,move,bound='')=>'info depth '+d+' seldepth 12 multipv '+r+' score cp '+score+(bound?' '+bound:'')+' nodes 200 pv '+move;
const moves=['7g7f','2g2f','5g5f','6g6f'];
const old=[line(8,1,90,moves[0]),line(8,2,80,moves[1]),line(8,3,70,moves[2])];
let r=parse([...old,line(9,1,110,moves[1]),'bestmove '+moves[1]],1,3,moves);
assert.equal(r.bestmove,moves[1]);assert.equal(r.candidates[0].move,moves[1]);assert.equal(r.candidates[0].evaluation.value,110);assert.equal(r.depth,9);assert.equal(r.analysisMismatch,true);
r=parse([...old,line(9,1,110,moves[1],'lowerbound'),'bestmove '+moves[1]],-1,3,moves);
assert.equal(r.candidates[0].evaluation.value,-80);assert.equal(r.depth,8);
r=parse([...old,'bestmove '+moves[3]],1,3,moves);assert.equal(r.primary,null);assert.equal(r.bestmove,moves[3]);
assert.throws(()=>parse([...old,'bestmove 1a1b'],1,3,moves),/illegal or missing bestmove/);
r=parse([...old,'bestmove '+moves[0]],1,3,moves);assert.equal(r.analysisMismatch,false);assert.equal(r.candidates.length,3);
console.log('USI final move parser regression cases passed');
