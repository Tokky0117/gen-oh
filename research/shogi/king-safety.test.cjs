const assert=require('node:assert/strict');
const test=require('node:test');
const {evaluator,fromSfen,search,usi,legal}=require('./engine.cjs');
const {correction,withKingSafety}=require('./king-safety.cjs');
const model=require('../pretrain/models/1m.json');
const {positions}=require('./budget-positions.json');
const {experiment}=require('../results/king-safety-pilot.json');
const base=evaluator(model,'search');
test('correction reverses with sides and weight zero preserves original score',()=>{
  for(const sf of positions){
    const s=fromSfen(sf);
    const mirror={...s,board:s.board.slice().reverse().map(p=>-p),hands:[s.hands[1],s.hands[0]],turn:-s.turn};
    assert(Math.abs(correction(s)+correction(mirror))<1e-9);
    assert.equal(withKingSafety(base,0)(s),base(s));
  }
});
test('fixed-depth pilot reproduces legal decisions',()=>{
  const enhanced=withKingSafety(base);
  for(const row of experiment.rows){
    const s=fromSfen(row.sfen), options={maxDepth:2,quietDepth:0};
    for(const [key,ev] of [['baseline',base],['experimental',enhanced]]){
      const result=search(s,ev,options);
      assert.equal(result.depth,2);
      assert.equal(usi(result.action),row[key]);
      assert(legal(s).some(a=>usi(a)===row[key]));
    }
  }
});
