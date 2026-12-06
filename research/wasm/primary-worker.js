// Fairy-Stockfish is the sole search engine; the local engine handles board rules.
const game=self.Shogi,rules={max:0,recovery:0,initial:0,cost:1};
const legal=s=>game.legal(s,rules),advance=(s,a)=>game.outcomes(s,a,rules)[0];
const square=i=>String(9-i%9)+'abcdefghi'[Math.floor(i/9)];
const usi=a=>a.kind==='drop'?' PLNSGBR'[a.piece]+'*'+square(a.dst):square(a.src)+square(a.dst)+(a.promote?'+':'');
const assert=(v,m)=>{if(!v)throw Error(m||'Invalid state');};
let match,history,moves,end,config,running=false,reply,id=0;
function repetition(){
 const key=game.key(match),seen=history.filter(x=>x.key===key);
 history.push({key,turn:match.turn,checked:game.check(match.board,match.turn),ply:match.ply});
 if(seen.length<3)return null;
 const cycle=history.filter(x=>x.ply>seen[0].ply);
 const checkers=[1,-1].filter(side=>cycle.filter(x=>x.turn===-side).every(x=>x.checked));
 return checkers.length===1?{winner:-checkers[0],reason:'perpetual_check'}:{winner:0,reason:'repetition'};
}
function actions(){if(end)return [];const a=legal(match);if(!a.length)end={winner:-match.turn,reason:'no_legal_moves'};return a;}
function send(type,decision){const a=actions();self.postMessage({type,state:match,actions:a,end,config,moves:moves.slice(),...(decision?{decision}:{})});}
function play(a){const move=usi(a),label=game.label(match,a);match=advance(match,a);moves.push(move);end=repetition();return {move,label};}
function annotate(c){
 let cursor=match;const labels=[],pv=[];
 for(const move of c.pv){const a=legal(cursor).find(a=>usi(a)===move);assert(a,'Fairy-Stockfishの読み筋に非合法手: '+move);labels.push(game.label(cursor,a));pv.push(move);cursor=advance(cursor,a);}
 assert(pv[0]===c.move,'候補と読み筋が不一致');
 return {...c,pv,pv_labels:labels,pv_truncated:false};
}
async function decide(){
 const a=actions();if(end)return;
 const start=performance.now(),request=++id;
 const result=await new Promise((resolve,reject)=>{
  reply={id:request,resolve,reject};
  self.postMessage({type:'teacher-request',id:request,sfen:sfen(match),turn:match.turn,legalMoves:a.map(usi),depth:config.depth});
 });
 assert(result.candidates?.length===Math.min(3,a.length),'候補数が不正');
 assert(result.depth>0&&result.depth<=config.depth,'探索深さが不正');
 const candidates=result.candidates.map(annotate),chosen=candidates[0];
 const action=a.find(x=>usi(x)===chosen.move);assert(action,'CPUの着手が非合法');
 send('cpu',{...play(action),evaluation:chosen.evaluation,depth:result.depth,candidates,analysisLabel:'Fairy-Stockfish WASM・実戦候補（深さ'+config.depth+'上限）',elapsedMs:Math.round(performance.now()-start)});
}
self.onmessage=async({data})=>{
 if(data.type==='teacher-response'){
  if(reply?.id===data.id){const p=reply;reply=null;data.error?p.reject(Error(data.error)):p.resolve(data.result);}
  return;
 }
 if(running)return;running=true;
 try{
  if(data.type==='start'){
   assert(data.model==='teacher'&&[1,-1].includes(data.human)&&[4,8,12].includes(data.budget),'設定が不正');
   config={model:'teacher',human:data.human,budget:data.budget,depth:data.budget};match=game.initial(rules);history=[];moves=[];end=repetition();send('ready');
   if(match.turn!==config.human)await decide();
  }else if(data.type==='turn'){
   assert(match&&!end&&match.turn===config.human,'手番が不正');
   const a=actions().find(a=>usi(a)===data.move);assert(a,'非合法手');send('human',play(a));if(!end)await decide();
  }
 }catch(e){self.postMessage({type:'error',message:String(e.message||e)});}
 finally{running=false;}
};
