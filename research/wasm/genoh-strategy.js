// No local shogi evaluation or search: Fairy-Stockfish provides the scores.
(function(root){
'use strict';
const zero={max:0,recovery:0,initial:0,cost:1};
// Shared UI levels; standard shogi uses engine skill/time, GEN-OH uses search depth.
const profiles=Object.freeze({
 4:Object.freeze({label:'入門',skill:0,ms:300,depth:4,magicDepth:2}),
 6:Object.freeze({label:'初級',skill:5,ms:700,depth:6,magicDepth:3}),
 8:Object.freeze({label:'中級',skill:12,ms:1500,depth:8,magicDepth:4}),
 10:Object.freeze({label:'上級',skill:20,ms:3000,depth:10,magicDepth:4}),
 12:Object.freeze({label:'最強',skill:20,ms:6000,depth:12,magicDepth:4})
});
const square=i=>String(9-i%9)+'abcdefghi'[Math.floor(i/9)];
const usi=a=>a.kind==='drop'?' PLNSGBR'[a.piece]+'*'+square(a.dst):square(a.src)+square(a.dst)+(a.promote?'+':'');
const score=e=>e.type==='cp'?e.value:(e.winner==='sente'?1:-1)*(100000-Math.min(999,e.moves||0));
function invariant(ok,m){if(!ok)throw Error(m);}
async function choose({E,s,rules,mode,engine,sfen,history,active=()=>true,progress=()=>{}}){
 const start=performance.now(),side=s.turn,all=E.legal(s,rules),normal=all.filter(a=>a.kind!=='magic');
 const magic=mode!=='normal'&&!E.check(s.board,side)?all.filter(a=>a.kind==='magic'):[];
 invariant(normal.length||magic.length,'No legal action');
 const rows=[];let calls=0,search=null;
 const profile=profiles[rules.depth];invariant(profile,'Invalid CPU strength');
 const mp=n=>mode!=='normal'?rules.mpValue*(n.mp[0]-n.mp[1]):0;
 async function ask(n,moves,depth,limit,options){
  invariant(active(),'Cancelled');calls++;progress(calls);
  const result=await engine.candidates(sfen(n),n.turn,moves,depth,limit,options);
  invariant(active(),'Cancelled');return result;
 }
 if(normal.length){
  let result;
  if(mode==='normal'&&history){
   invariant(active(),'Cancelled');calls++;progress(calls);
   result=await engine.play(sfen(s),side,normal.map(usi),history,profile);
   invariant(active(),'Cancelled');search=result.search;
  }else result=await ask(s,normal.map(usi),profile.depth,3);
  if(result.bestmove)invariant(result.candidates[0]?.move===result.bestmove,'Final move not first in adapter result');
  for(const c of result.candidates){
   const a=normal.find(a=>usi(a)===c.move);invariant(a,'Illegal engine action');
   const n=E.outcomes(s,a,rules)[0];
   rows.push({a,value:c.evaluation?side*(score(c.evaluation)+mp(n)):null,evaluation:c.evaluation,depth:c.depth??result.depth,pv:c.pv,kind:'normal',analysisMismatch:result.analysisMismatch??false,evaluationRetried:result.evaluationRetried??false});
  }
 }
 // D25: use exactly the same legal weighted distribution as actual sampling.
 // Evaluate every legal outcome at the configured magic depth, MultiPV 1.
 for(const a of magic){
  const outcomes=E.distribution(s,a,rules),branches=[];
  invariant(outcomes.length,'Missing magic outcomes');
  for(const {state:n,probability} of outcomes){
   const moves=E.legal(n,zero).map(usi);
   let evaluation,depth=0,pv=[];
   if(!moves.length){
    invariant(!E.legal(n,rules).length,'Magic-only continuation cannot be evaluated as normal shogi');
    evaluation=E.check(n.board,n.turn)?{type:'mate',winner:n.turn===1?'gote':'sente',moves:0}:{type:'cp',value:0};
   }else{
    const result=await ask(n,moves,profile.magicDepth,1);
    evaluation=result.candidates[0].evaluation;depth=result.depth;pv=result.candidates[0].pv;
   }
   branches.push({piece:E.NAMES[Math.abs(n.board[a.dst])],probability,evaluation,depth,pv,value:side*(score(evaluation)+mp(n))});
  }
  rows.push({a,value:branches.reduce((v,b)=>v+b.value*b.probability,0),kind:'magic',branches});
 }
 if(mode!=='normal')rows.sort((a,b)=>b.value-a.value);
 invariant(rows.length,'Empty engine result');
 return {action:rows[0].a,value:rows[0].value,alternatives:rows.slice(0,3),allCandidates:rows,nodes:calls,ms:Math.round(performance.now()-start),engine:'Fairy-Stockfish WASM 1.1.12',mode,magicEvaluated:magic.length,strength:profile.label,strengthLevel:rules.depth,search};
}
root.GenOhFairy={choose,usi,profiles};
if(typeof module!=='undefined')module.exports={choose,usi,profiles};
})(globalThis);
