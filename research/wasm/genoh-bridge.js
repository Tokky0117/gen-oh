// Check isolation before the first player move, not after the player commits.
function engineEnvironmentReady(){return globalThis.crossOriginIsolated===true&&typeof SharedArrayBuffer==='function';}
function prepareGame(){
 if(engineEnvironmentReady()){
  if(new URL(location.href).searchParams.has('repair'))window.history.replaceState(null,'',location.pathname);
  reset();return;
 }
 const main=document.querySelector('main');main.hidden=true;main.inert=true;
 const panel=$('isolationProblem');panel.hidden=false;
 const controller=navigator.serviceWorker?.controller?.scriptURL||'なし';
 $('isolationDetails').textContent='分離: '+String(globalThis.crossOriginIsolated)+' / 共有メモリ: '+typeof SharedArrayBuffer+' / SW: '+controller+' / ホーム画面: '+String(navigator.standalone===true||matchMedia('(display-mode: standalone)').matches);
 const canRepair=globalThis.isSecureContext&&navigator.serviceWorker;
 const attempted=new URL(location.href).searchParams.has('repair');
 $('isolationMessage').textContent=canRepair&&!attempted?'起動環境を再確認しています。':'この起動環境では共有メモリが利用できません。';
 if(canRepair&&!attempted)location.replace('./index.html?repair=1');
}
const hasMagic=()=>mode==='genoh'||mode==='genoh_magic';
const positionNotation=n=>mode==='chess'?ChessRules.fen(n):sfen(n);
const moveNotation=a=>mode==='chess'?ChessRules.uci(a):GenOhFairy.usi(a);
const engineOptions=()=>({hash:1,variant:mode==='chess'?'chess':'shogi'});
let fairy=null,displayEvaluator=null;
function cancelCPU(){generation++;if(displayEvaluator){displayEvaluator.close();displayEvaluator=null;}if(fairy){fairy.close();fairy=null;}busy=false;}
async function startCPU(){
 if(!engineEnvironmentReady()){$('status').textContent='共有メモリを利用できません。Safariで起動し直してください。';return;}
 busy=true;render();const token=++generation;
 try{
  if(!fairy)fairy=new BrowserTeacher(()=>Stockfish(),engineOptions());
  const result=mode==='chess'?await chooseChess():await GenOhFairy.choose({E,s,rules,mode,engine:fairy,sfen,history:mode==='normal'?{initial:sfen(history[0]),moves:records.map(r=>GenOhFairy.usi(r.action))}:undefined,active:()=>token===generation,progress:n=>{if(token===generation)$('status').textContent='Fairy-Stockfish 思考中…（評価 '+n+' 件）';}});
  if(token!==generation)return;
  if(!E.legal(s,rules).some(a=>JSON.stringify(a)===JSON.stringify(result.action)))throw Error('非合法着手');
  const chosen=E.sampleOutcome(E.distribution(s,result.action,rules));
  if(!chosen)throw Error('行動結果なし');
  const before=s,after=chosen.state;
  const positionEvaluation={before:null,after:null,depth:4,scope:'board-only'};
  try{
   if(!displayEvaluator)displayEvaluator=new BrowserTeacher(()=>Stockfish(),engineOptions());
   for(const [key,n] of [['before',before],['after',after]]){
    if(token!==generation)return;
    const moves=E.legal(n,{...rules,max:0,recovery:0,initial:0,cost:1}).map(moveNotation);
    if(!moves.length){if(E.check(n.board,n.turn))positionEvaluation[key]={type:'mate',winner:n.turn===1?'gote':'sente',moves:0};continue;}
    const scored=await displayEvaluator.candidates(positionNotation(n),n.turn,moves,4,1);
    positionEvaluation[key]=scored.candidates[0]?.evaluation??null;
   }
  }catch(e){if(token!==generation)return;displayEvaluator?.close();displayEvaluator=null;positionEvaluation.error=String(e);}
  if(token!==generation)return;
  accept({...result,positionEvaluation},chosen);
 }catch(error){
  if(token!==generation)return;
  cancelCPU();render();$('status').textContent='Fairy-Stockfishエラー: '+error.message+'。待った・新規対局で再開してください。';
 }
}
async function chooseChess(){
 const start=performance.now(),profile=GenOhFairy.profiles[rules.depth],legal=ChessRules.legal(s),byMove=new Map(legal.map(a=>[ChessRules.uci(a),a]));
 const result=await fairy.play(ChessRules.fen(s),s.turn,[...byMove.keys()],{initial:ChessRules.fen(history[0]),moves:records.map(r=>ChessRules.uci(r.action))},profile);
 const action=byMove.get(result.bestmove);if(!action)throw Error('非合法チェス着手');
 const alternatives=result.candidates.map(c=>({a:byMove.get(c.move),evaluation:c.evaluation,depth:c.depth,pv:c.pv,kind:'normal',value:c.evaluation?.type==='cp'?s.turn*c.evaluation.value:null}));
 return {action,alternatives,allCandidates:alternatives,engine:'Fairy-Stockfish WASM 1.1.12',mode:'chess',nodes:1,magicEvaluated:0,strength:profile.label,strengthLevel:rules.depth,search:result.search,ms:Math.round(performance.now()-start)};
}
function accept(result,chosen){decision={...result,alternatives:result.alternatives.map(x=>({...x,label:E.label(s,x.a)}))};commit(result.action,decision,chosen);}
function evaluationText(e){if(!e)return '評価未取得';return e.type==='cp'?(e.value>=0?'+':'')+e.value+' cp':(e.winner==='sente'?(mode==='chess'?'白':'先手'):(mode==='chess'?'黒':'後手'))+'詰み '+e.moves;}
function showDecision(d){
 if(!d)return 'まだCPUは行動していません。';
 return [d.engine+' / '+d.strength+' / '+d.ms+' ms',d.search?'探索深さ '+d.search.depth+' / '+d.search.nodes+' nodes / Skill '+d.search.skill+' / Hash '+d.search.hashMiB+' MB':'評価呼び出し '+d.nodes+' 回',
  ...d.alternatives.map((x,i)=>(i===0?'着手: ':'参考候補 '+(i+1)+': ')+x.label+'　'+(x.kind==='normal'?evaluationText(x.evaluation)+' / 深さ '+x.depth+' / '+x.pv.join(' '):'変身期待値（CPU視点） '+Math.round(x.value)+'\n'+x.branches.map(b=>'  '+b.piece+' '+(100*b.probability).toFixed(1)+'%: '+evaluationText(b.evaluation)+' / '+b.pv.join(' ')).join('\n'))+(d.mode!=='normal'?' / MP込み '+Math.round(x.value):''))].join('\n');
}
function updateStrengthHint(){
 const p=GenOhFairy.profiles[rules.depth];
 $('strengthHint').textContent=!hasMagic()?'着手探索 '+p.ms/1000+' 秒 / Skill '+p.skill+'（別途候補解析、NNUE無効）':'通常手 深さ '+p.depth+' / 変身結果 深さ '+p.magicDepth+'（局面により時間変動）';
}
function changeStrength(){
 if(busy){$('depth').value=String(strengths[mode]);return;}
 const depth=Number($('depth').value);if(!GenOhFairy.profiles[depth])return;
 strengths[mode]=depth;rules=modeRules();render();
}
function modeRules(){
 const depth=strengths[mode];
 return !hasMagic()?{...Shogi.DEFAULT,max:0,recovery:0,initial:0,cost:1,mpValue:0,depth}:{...genohRules[mode],depth};
}
function syncSettings(){
 if(!hasMagic())return;
 for(const k of ['max','recovery','initial','cost','mpValue'])$(k).value=String(genohRules[mode][k]);
 $('settingMsg').textContent='';
}
function changeMode(){
 const next=$('mode').value;
 if(!(next in strengths))return;
 if(matchActive&&records.length&&!confirm('対戦形式を変更して新規対局しますか？')){$('mode').value=mode;return;}
 mode=next;$('depth').value=String(strengths[mode]);rules=modeRules();syncSettings();reset();
}
function applySettings(){
 if(!hasMagic())return;
 const keys=['max','recovery','initial','mpValue'];
 const n={...Object.fromEntries(keys.map(k=>[k,Number($(k).value)])),cost:40,depth:Number($('depth').value)};
 if(!GenOhFairy.profiles[n.depth]||keys.some(k=>$(k).value===''||!$(k).checkValidity())||n.initial>n.max||n.recovery>n.max||n.cost>n.max||!Object.values(n).every(Number.isInteger)){$('settingMsg').textContent='MP設定を確認してください。';return;}
 if(matchActive&&records.length&&!confirm('設定を反映し、新規対局しますか？'))return;
 genohRules[mode]=n;strengths[mode]=n.depth;rules=modeRules();reset();$('settings').open=false;$('settingMsg').textContent='反映済み';
}

// Explicit update is navigation, not an automatic mid-game reload.
function checkUpdate(){
 if(records.length&&!confirm('最新版を確認すると対局を終了します。必要なら先に棋譜を保存してください。'))return;
 cancelCPU();location.replace('./index.html?repair=1');
}
