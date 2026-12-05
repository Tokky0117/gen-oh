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
const start=E.initial(r),data=[];
function add(name,s){data.push({name,sfen:sfen(s),inCheck:E.check(s.board,s.turn),baseline:E.evaluate(s)});}
assert.equal(sfen(start),'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1');
add('initial',start);
const magics=E.legal(start,r).filter(a=>a.kind==='magic'&&[10,16,18,20].includes(a.dst));
assert(magics.length>0);
for(const a of magics)for(const [i,s] of E.outcomes(start,a,r).entries())add('magic-'+a.dst+'-'+i,s);
function sparse(pieces,turn=1,hands=[Array(7).fill(0),Array(7).fill(0)]){const board=Array(81).fill(0);for(const [i,p] of Object.entries(pieces))board[i]=p;return {board,hands,turn,mp:[6,6],ply:0};}
add('rook',sparse({4:-8,76:8,39:7}));
add('pawn',sparse({4:-8,76:8,39:1}));
add('three-rooks',sparse({4:-8,76:8,37:7,39:7,41:7}));
add('promoted-and-hand',sparse({4:-8,76:8,39:13,41:-14},1,[[2,0,0,0,0,0,3],[1,0,0,0,0,1,0]]));
add('in-check',sparse({4:-8,76:8,40:-7}));
assert(data.at(-1).inCheck);
fs.writeFileSync(process.argv[2]||'fixtures.json',JSON.stringify(data,null,2)+'\n');
console.log(data.length+' fixtures generated');
