// Experimental king-safety correction for the learned linear evaluator.
// Signed centipawn-like score, positive for sente. No changes to the trained weights.
const dist = (a,b) => Math.max(Math.abs(Math.floor(a/9)-Math.floor(b/9)),Math.abs(a%9-b%9));
const guard = [0,12,8,8,38,48,14,14,0,30,30,30,30,24,24];
const threat = [0,8,16,22,28,32,34,40,0,32,32,32,32,48,52];
const hand = [8,14,20,28,32,40,48];
function safety(state, side) {
  const king = state.board.indexOf(side*8);
  if (king<0) throw new Error('missing king');
  let cover=0, pressure=0, empty=0;
  for(let i=0;i<81;i++){
    const d=dist(i,king);
    if(!d||d>2)continue;
    const p=state.board[i];
    if(!p){if(d===1)empty++;continue;}
    if(p*side>0)cover+=guard[Math.abs(p)]*(d===1?1:0.25);
    else pressure+=threat[Math.abs(p)]*(d===1?1:0.5);
  }
  const enemyHand=state.hands[side===1?1:0];
  const reserve=enemyHand.reduce((sum,n,i)=>sum+hand[i]*Math.min(n,2),0);
  // This is a proximity heuristic, not a count of legal checking drops.
  return cover-pressure-reserve*empty/8;
}
function correction(state){return safety(state,1)-safety(state,-1);}
function withKingSafety(base, weight=1){
  if(!Number.isFinite(weight)||weight<0)throw new Error('invalid king-safety weight');
  // Full evaluation deliberately used: base.after cannot update nonlinear terms.
  return state=>base(state)+weight*correction(state);
}
module.exports={safety,correction,withKingSafety};
