// Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only.
// Independent orthodox chess rules. Signed IDs: white positive; 64 row-major squares.
(function(root){
'use strict';
const P=1,N=2,B=3,R=4,Q=5,K=8,NAMES=['','ポーン','ナイト','ビショップ','ルーク','クイーン','','','キング'];
const GLYPHS={1:'♙',2:'♘',3:'♗',4:'♖',5:'♕',8:'♔','-1':'♟︎','-2':'♞','-3':'♝','-4':'♜','-5':'♛','-8':'♚'};
const symbols={1:'p',2:'n',3:'b',4:'r',5:'q',8:'k'},idx=t=>t===1?0:1;
const sq=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8)),index=x=>(8-Number(x[1]))*8+'abcdefgh'.indexOf(x[0]);
const ortho=[[1,0],[-1,0],[0,1],[0,-1]],diag=[[1,1],[1,-1],[-1,1],[-1,-1]],king=[...ortho,...diag],knight=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const at=(r,c)=>r>=0&&r<8&&c>=0&&c<8?r*8+c:-1;
const directions=p=>p===N?knight:p===B?diag:p===R?ortho:king;
function fromFen(fen){
 const [layout,turn,rights,ep,half,full]=fen.split(' '),rows=layout.split('/'),board=[];
 if(rows.length!==8||!['w','b'].includes(turn))throw Error('Invalid FEN');
 for(const row of rows){let n=0;for(const ch of row){if(/^[1-8]$/.test(ch)){for(let i=0;i<Number(ch);i++)board.push(0);n+=Number(ch);}else{const p=Object.keys(symbols).find(k=>symbols[k]===ch.toLowerCase());if(!p)throw Error('Invalid FEN piece');board.push(Number(p)*(ch===ch.toUpperCase()?1:-1));n++;}}if(n!==8)throw Error('Invalid FEN rank');}
 if(board.filter(p=>p===K).length!==1||board.filter(p=>p===-K).length!==1)throw Error('Invalid FEN kings');
 return {board,turn:turn==='w'?1:-1,castling:['K','Q','k','q'].reduce((v,c,i)=>v|(rights.includes(c)?1<<i:0),0),ep:ep==='-'?-1:index(ep),half:Number(half),full:Number(full),ply:0,mp:[0,0],hands:[[],[]]};
}
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const initial=()=>fromFen(START);
function fen(s){
 const rows=[];for(let r=0;r<8;r++){let row='',empty=0;for(let c=0;c<8;c++){const p=s.board[r*8+c];if(!p){empty++;continue;}if(empty){row+=empty;empty=0;}const ch=symbols[Math.abs(p)];row+=p>0?ch.toUpperCase():ch;}if(empty)row+=empty;rows.push(row);}
 return rows.join('/')+' '+(s.turn===1?'w':'b')+' '+(['K','Q','k','q'].filter((_,i)=>s.castling&(1<<i)).join('')||'-')+' '+(s.ep<0?'-':sq(s.ep))+' '+s.half+' '+s.full;
}
function attacked(b,target,side){
 const tr=target>>3,tc=target%8;
 for(let i=0;i<64;i++){const p=b[i]*side;if(p<=0)continue;const r=i>>3,c=i%8;
  if(p===P){if(tr===r-side&&Math.abs(tc-c)===1)return true;continue;}
  for(const [dr,dc] of directions(p)){for(let j=1;j<=7;j++){const t=at(r+dr*j,c+dc*j);if(t<0)break;if(t===target)return true;if(b[t]||p===N||p===K)break;}}
 }return false;
}
const check=(b,side)=>attacked(b,b.indexOf(K*side),-side);
const rookBit={63:1,56:2,7:4,0:8};
function apply(s,a){
 const b=s.board.slice(),p=b[a.src],captured=b[a.dst],side=s.turn;
 b[a.src]=0;b[a.dst]=a.promotion?side*({q:Q,r:R,b:B,n:N}[a.promotion]):p;
 if(a.flag==='ep')b[a.dst+8*side]=0;
 if(a.flag==='castle'){const r=a.dst>a.src?a.src+3:a.src-4,t=a.dst>a.src?a.src+1:a.src-1;b[t]=b[r];b[r]=0;}
 let castling=s.castling;if(Math.abs(p)===K)castling&=side===1?~3:~12;if(Math.abs(p)===R)castling&=~(rookBit[a.src]||0);if(Math.abs(captured)===R)castling&=~(rookBit[a.dst]||0);
 return {...s,board:b,turn:-side,castling,ep:Math.abs(p)===P&&Math.abs(a.dst-a.src)===16?(a.src+a.dst)/2:-1,half:Math.abs(p)===P||captured||a.flag==='ep'?0:s.half+1,full:s.full+(side===-1?1:0),ply:s.ply+1};
}
function legal(s){
 const b=s.board,side=s.turn,out=[];
 for(let i=0;i<64;i++){const p=b[i]*side;if(p<=0)continue;const r=i>>3,c=i%8;
  const add=(dst,flag='')=>{if(Math.abs(b[dst])===K)return;if(p===P&&(dst>>3===0||dst>>3===7)){for(const promotion of ['q','r','b','n'])out.push({kind:'move',src:i,dst,promotion,flag});}else out.push({kind:'move',src:i,dst,promotion:'',flag});};
  if(p===P){
   const t=at(r-side,c);if(t>=0&&!b[t]){add(t);const u=at(r-2*side,c);if(r===(side===1?6:1)&&!b[u])add(u);}
   for(const dc of [-1,1]){const t=at(r-side,c+dc);if(t<0)continue;if(b[t]*side<0)add(t);else if(t===s.ep&&!b[t]&&b[t+8*side]===-side*P)add(t,'ep');}
  }else{
   for(const [dr,dc] of directions(p))for(let j=1;j<=7;j++){const t=at(r+dr*j,c+dc*j);if(t<0||b[t]*side>0)break;add(t);if(b[t]||p===K||p===N)break;}
   const home=side===1?60:4,bits=side===1?[1,2]:[4,8];
   if(p===K&&i===home&&!check(b,side)){
    if((s.castling&bits[0])&&b[i+3]===side*R&&!b[i+1]&&!b[i+2]&&!attacked(b,i+1,-side)&&!attacked(b,i+2,-side))add(i+2,'castle');
    if((s.castling&bits[1])&&b[i-4]===side*R&&!b[i-1]&&!b[i-2]&&!b[i-3]&&!attacked(b,i-1,-side)&&!attacked(b,i-2,-side))add(i-2,'castle');
   }
  }
 }return out.filter(a=>!check(apply(s,a).board,side));
}
const uci=a=>sq(a.src)+sq(a.dst)+(a.promotion||'');
function label(s,a,n=apply(s,a)){
 if(a.flag==='castle')return (a.dst>a.src?'O-O':'O-O-O')+(check(n.board,n.turn)?legal(n).length?'+':'#':'');
 const p=Math.abs(s.board[a.src]),capture=!!s.board[a.dst]||a.flag==='ep';let text=p===P?(capture?sq(a.src)[0]:''):symbols[p].toUpperCase();
 if(p!==P){const other=legal(s).filter(x=>x.src!==a.src&&x.dst===a.dst&&s.board[x.src]===s.board[a.src]);if(other.length)text+=!other.some(x=>x.src%8===a.src%8)?sq(a.src)[0]:!other.some(x=>x.src>>3===a.src>>3)?sq(a.src)[1]:sq(a.src);}
 return text+(capture?'x':'')+sq(a.dst)+(a.promotion?'='+a.promotion.toUpperCase():'')+(check(n.board,n.turn)?legal(n).length?'+':'#':'');
}
function key(s){return fen(s).split(' ').slice(0,3).join(' ')+' '+(s.ep>=0&&legal(s).some(a=>a.flag==='ep')?sq(s.ep):'-');}
function insufficient(s){const p=s.board.map((v,i)=>({p:Math.abs(v),color:((i>>3)+i%8)%2})).filter(x=>x.p&&x.p!==K);return !p.length||(p.length===1&&[N,B].includes(p[0].p))||(p.every(x=>x.p===B)&&new Set(p.map(x=>x.color)).size===1);}
function status(s,history,moves=legal(s)){
 if(!moves.length)return {winner:check(s.board,s.turn)?-s.turn:0,reason:check(s.board,s.turn)?'checkmate':'stalemate'};
 if(insufficient(s))return {winner:0,reason:'insufficient-material'};
 const k=key(s),repeats=history.filter(x=>key(x)===k).length;
 if(s.half>=150||repeats>=5)return {winner:0,reason:s.half>=150?'75-move':'fivefold'};
 // Claimable draws: auto-adjudicated in this single-player test edition.
 if(s.half>=100||repeats>=3)return {winner:0,reason:s.half>=100?'50-move-auto':'threefold-auto'};
 return {winner:null,reason:null};
}
const distribution=(s,a)=>legal(s).some(x=>uci(x)===uci(a))?[{state:apply(s,a),probability:1}]:[];
root.ChessRules={initial,fromFen,fen,legal,apply,check,key,status,uci,label,distribution,sampleOutcome:b=>b[0]||null,idx,sq,NAMES,GLYPHS,DEFAULT:{max:0,recovery:0,initial:0,cost:1,mpValue:0,depth:8}};
})(globalThis);
