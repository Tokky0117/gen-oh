// Exercise the exact engine embedded in the playable prototype.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const source=html.match(/<script\b[^>]*\bid=["']engine["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
assert(source,'embedded engine not found');
const sandbox={};vm.createContext(sandbox);vm.runInContext(source,sandbox);
const E=sandbox.Shogi,r={...E.DEFAULT,initial:4};
const code=['','P','L','N','S','G','B','R','K','+P','+L','+N','+S','+B','+R'];
function sfen(s){
  const rows=[];
  for(let y=0;y<9;y++){let row='',empty=0;for(let x=0;x<9;x++){
    const p=s.board[y*9+x];if(!p){empty++;continue;}
    if(empty){row+=empty;empty=0;}const c=code[Math.abs(p)];assert(c);
    row+=p>0?c:c.toLowerCase();
  }if(empty)row+=empty;rows.push(row);}
  let hands='';
  for(const [i,sign] of [[0,1],[1,-1]])for(const t of [7,6,5,4,3,2,1]){
    const n=s.hands[i][t-1];if(n)hands+=(n>1?n:'')+(sign>0?code[t]:code[t].toLowerCase());
  }
  return rows.join('/')+' '+(s.turn===1?'b':'w')+' '+(hands||'-')+' '+(s.ply+1);
}
// Deterministic, grouped by independent game seed (no train/test leakage).
let state=1;
function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
const pick=xs=>xs[Math.floor(random()*xs.length)];
const data=[];
function mirror(s){return {...s,board:Array.from(s.board).reverse().map(x=>-x),hands:[s.hands[1],s.hands[0]],mp:[s.mp[1],s.mp[0]],turn:-s.turn};}
function add(s,game,step){
 for(const [variant,n] of [['original',s],['mirror',mirror(s)]])
  data.push({name:game+'-'+step+'-'+variant,game,step,variant,split:game<=8?'calibration':'validation',sfen:sfen(n),inCheck:E.check(n.board,n.turn),baseline:E.evaluate(n)});
}
for(let game=1;game<=12;game++){
 state=game*1777+12345;
 let s=E.initial(r);
 for(let ply=0;ply<32;ply++){
  const legal=E.legal(s,r);if(!legal.length)break;
  if(ply%4===0)add(s,game,ply);
  const magic=legal.filter(a=>a.kind==='magic');
  const captures=legal.filter(a=>a.kind!=='magic'&&s.board[a.dst]*s.turn<0);
  const normal=legal.filter(a=>a.kind!=='magic');
  const a=pick(magic.length&&random()<.22?magic:captures.length&&random()<.4?captures:normal.length?normal:legal);
  const next=E.outcomes(s,a,r);assert(next.length);s=pick(next);
 }
}
assert(data.length>=100);
fs.writeFileSync(process.argv[2],JSON.stringify(data,null,2)+'\n');
console.log(data.length+' calibration positions from 12 seeded games');
