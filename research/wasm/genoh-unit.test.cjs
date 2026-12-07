require('./teacher-client.test.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {build}=require('./genoh-build.cjs');
const html=build();assert.match(html,/id="appVersion">v\d+\.\d+\.\d+ TEST/);assert(html.includes('id="appBuild">__APP_BUILD__'));const sandbox={performance,console,module:{exports:{}}};
vm.createContext(sandbox);
for(const m of html.matchAll(/<script(?: id="engine")?>([\s\S]*?)<\/script>/g)){if(m[1].includes("const E=Shogi,$="))continue;vm.runInContext(m[1],sandbox);}
const E=sandbox.Shogi,G=sandbox.GenOhFairy,sfen=vm.runInContext('sfen',sandbox);
const C=sandbox.ChessRules;
const perft=(s,n)=>n===0?1:C.legal(s).reduce((sum,a)=>sum+perft(C.apply(s,a),n-1),0);
assert.equal(perft(C.initial(),1),20);assert.equal(perft(C.initial(),2),400);assert.equal(perft(C.initial(),3),8902);
const castle=C.fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');assert.equal(C.legal(castle).filter(a=>a.flag==='castle').length,2);
const castled=C.apply(castle,C.legal(castle).find(a=>C.uci(a)==='e1g1'));assert.equal(castled.board[62],8);assert.equal(castled.board[61],4);assert.equal(castled.castling,12);
const ep=C.fromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');const epa=C.legal(ep).find(a=>C.uci(a)==='e5d6');assert.equal(epa.flag,'ep');assert.equal(C.apply(ep,epa).board[27],0);
const pinned=C.fromFen('k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');assert(!C.legal(pinned).some(a=>a.flag==='ep'));
const promo=C.fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');assert.equal(C.legal(promo).filter(a=>a.promotion).length,4);
for(const [fen,reason] of [['7k/6Q1/6K1/8/8/8/8/8 b - - 0 1','checkmate'],['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1','stalemate'],['4k3/8/8/8/8/8/8/4K3 w - - 0 1','insufficient-material'],['4k3/8/8/8/8/8/8/R3K3 w - - 100 51','50-move-auto']]){const s=C.fromFen(fen);assert.equal(C.status(s,[s]).reason,reason);}
assert.equal(C.status(C.initial(),[C.initial(),C.initial(),C.initial()]).reason,'threefold-auto');
console.log('chess perft and special rules passed');
const normal={...E.DEFAULT,max:0,initial:0,recovery:0,cost:1,mpValue:0,depth:4},genoh={...E.DEFAULT,initial:40,depth:4};
const state=E.initial(normal);
assert.equal(E.DEFAULT.max,100);assert.equal(E.DEFAULT.recovery,3);assert.equal(E.DEFAULT.cost,40);assert.equal(E.DEFAULT.initial,0);assert.equal(E.DEFAULT.mpValue,4);
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
const make=(piece,side=1,dst=40)=>{const b=Array(81).fill(0);b[4]=-8;b[76]=8;b[dst]=piece;return {board:b,hands:[Array(7).fill(0),Array(7).fill(0)],mp:[40,40],turn:side,ply:0};};
const magicAction=dst=>({kind:'magic',dst});
const strengths=[0,10,27,30,47,50,77,80],groups=[0,1,2,2,3,3,4,4],mods=[0,1,.7,.5,.65];
function expected(t,j){return Math.exp(-5*Math.abs(strengths[j]-strengths[t])/100)*(groups[t]===groups[j]?mods[groups[t]]:1);}
for(const owner of [1,-1])for(let t=1;t<=7;t++){
 const s=make(owner*t,1,39),a=magicAction(39),d=E.distribution(s,a,genoh);
 assert.equal(d.length,6);assert(E.legal(s,genoh).some(x=>x.kind==='magic'&&x.dst===39));
 const sum=d.reduce((v,b)=>v+expected(t,Math.abs(b.state.board[39])),0);
 for(const b of d){const j=Math.abs(b.state.board[39]);assert.notEqual(j,t);assert.equal(Math.sign(b.state.board[39]),owner);close(b.probability,expected(t,j)/sum);assert.equal(b.state.mp[0],0);assert.equal(b.state.mp[1],43);assert.equal(b.state.turn,-1);}
 close(d.reduce((v,b)=>v+b.probability,0),1);
 let lo=0;for(const b of d){assert.equal(E.sampleOutcome(d,()=>lo+b.probability/2),b);lo+=b.probability;}
}
const p=E.distribution(make(1,1,39),magicAction(39),genoh);close(p.filter(b=>Math.abs(b.state.board[39])>=6).reduce((v,b)=>v+b.probability,0),0.05661173);
const promoted=E.distribution(make(9,1,39),magicAction(39),genoh);assert.equal(JSON.stringify(promoted.map(x=>x.probability)),JSON.stringify(p.map(x=>x.probability)));
const ng=make(5,1,39);ng.board[48]=1;const ngd=E.distribution(ng,magicAction(39),genoh);assert(!ngd.some(b=>b.state.board[39]===1));close(ngd.reduce((v,b)=>v+b.probability,0),1);
const dead=make(5,1,0);assert(!E.distribution(dead,magicAction(0),genoh).some(b=>[1,2,3].includes(b.state.board[0])));
const checked=make(-7,1,40);assert(E.check(checked.board,1));assert.equal(E.distribution(checked,magicAction(40),genoh).length,0);assert(!E.legal(checked,genoh).some(a=>a.kind==='magic'));
const unsafe=make(-5,1,31);unsafe.board[76]=0;unsafe.board[58]=8;const safe=E.distribution(unsafe,magicAction(31),genoh);assert(safe.length>0&&!safe.some(b=>Math.abs(b.state.board[31])===7));assert(safe.every(b=>!E.check(b.state.board,1)));
assert.equal(E.distribution(make(8,1,39),magicAction(39),genoh).length,0);
assert.equal(E.distribution({...make(1,1,39),mp:[39,40]},magicAction(39),genoh).length,0);
const normalStart=E.initial();assert.equal(normalStart.mp[0],3);assert.equal(normalStart.mp[1],0);assert.equal(E.initial({...E.DEFAULT,recovery:10}).mp[0],10);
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
 for(const row of b.allCandidates.filter(x=>x.kind==='magic')){
  const expected=E.distribution(s,row.a,genoh);
  close(row.branches.reduce((n,x)=>n+x.probability,0),1);
  row.branches.forEach((x,i)=>close(x.probability,expected[i].probability));
  close(row.value,row.branches.reduce((v,x)=>v+x.value*x.probability,0));
 }
 const magicMode=await G.choose({E,s,rules:{...genoh,recovery:10},mode:'genoh_magic',engine:fake(),sfen});
 assert(magicMode.magicEvaluated>0);assert.equal(magicMode.mode,'genoh_magic');
 await assert.rejects(G.choose({E,s,rules:genoh,mode:'genoh',engine:e,sfen,active:()=>false}),/Cancelled/);
 console.log('integration-unit',JSON.stringify({normalCalls:engine.calls,magicActions:magic.length,magicCalls:e.calls}));
})().catch(e=>{console.error(e);process.exitCode=1;});
