require('./teacher-client.test.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {build}=require('./genoh-build.cjs');
const html=build(),sandbox={performance,console,module:{exports:{}}};
vm.createContext(sandbox);
for(const m of html.matchAll(/<script(?: id="engine")?>([\s\S]*?)<\/script>/g)){if(m[1].includes("const E=Shogi,$="))continue;vm.runInContext(m[1],sandbox);}
const E=sandbox.Shogi,G=sandbox.GenOhFairy,sfen=vm.runInContext('sfen',sandbox);
const normal={...E.DEFAULT,max:0,initial:0,recovery:0,cost:1,mpValue:0,depth:4},genoh={...E.DEFAULT,initial:4,depth:4};
const state=E.initial(normal);
assert.equal(E.legal(state,normal).length,30);assert.equal(E.choose,undefined);
function fake(){let calls=0;return {get calls(){return calls;},async candidates(notation,turn,moves,depth,limit){calls++;assert(moves.length);return {depth,candidates:moves.slice(0,limit).map((move,i)=>({move,pv:[move],evaluation:{type:'cp',value:turn*(100-i)}}))};}};}
(async()=>{
 const engine=fake(),a=await G.choose({E,s:state,rules:normal,mode:'normal',engine,sfen});
 assert.equal(a.magicEvaluated,0);assert.equal(engine.calls,1);assert.equal(a.alternatives.length,3);assert.equal(a.action.kind,'move');
 assert.equal(G.profiles[12].skill,20);assert.equal(G.profiles[12].ms,6000);assert.equal(G.profiles[4].magicDepth,2);
 assert.equal(a.strength,'入門');
 const playEngine={async play(notation,turn,moves,h,p){assert.equal(p.ms,6000);assert.equal(p.skill,20);assert.equal(h.initial,sfen(state));return {bestmove:moves[1],depth:0,candidates:[{move:moves[1],pv:[],evaluation:null,depth:0}],search:{skill:p.skill,budgetMs:p.ms}};}};
 const played=await G.choose({E,s:state,rules:{...normal,depth:12},mode:'normal',engine:playEngine,sfen,history:{initial:sfen(state),moves:[]}});
 assert.equal(G.usi(played.action),G.usi(E.legal(state,normal)[1]));assert.equal(played.value,null);assert.equal(played.strength,'最強');
 const e=fake(),s=E.initial(genoh),b=await G.choose({E,s,rules:genoh,mode:'genoh',engine:e,sfen});
 const magic=E.legal(s,genoh).filter(a=>a.kind==='magic');
 assert(magic.length>0);assert.equal(b.magicEvaluated,magic.length);
 assert.equal(e.calls,1+magic.reduce((n,a)=>n+E.outcomes(s,a,genoh).length,0));
 for(const row of b.allCandidates.filter(x=>x.kind==='magic'))assert(Math.abs(row.branches.reduce((n,x)=>n+x.probability,0)-1)<1e-9);
 await assert.rejects(G.choose({E,s,rules:genoh,mode:'genoh',engine:e,sfen,active:()=>false}),/Cancelled/);
 console.log('integration-unit',JSON.stringify({normalCalls:engine.calls,magicActions:magic.length,magicCalls:e.calls}));
})().catch(e=>{console.error(e);process.exitCode=1;});
