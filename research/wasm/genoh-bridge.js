let fairy=null;
function cancelCPU(){generation++;if(fairy){fairy.close();fairy=null;}busy=false;}
async function startCPU(){
 busy=true;render();const token=++generation;
 try{
  if(!fairy)fairy=new BrowserTeacher(()=>Stockfish());
  const result=await GenOhFairy.choose({E,s,rules,mode,engine:fairy,sfen,history:mode==='normal'?{initial:sfen(history[0]),moves:records.map(r=>GenOhFairy.usi(r.action))}:undefined,active:()=>token===generation,progress:n=>{if(token===generation)$('status').textContent='Fairy-Stockfish 思考中…（評価 '+n+' 件）';}});
  if(token!==generation)return;
  if(!E.legal(s,rules).some(a=>JSON.stringify(a)===JSON.stringify(result.action)))throw Error('非合法着手');
  accept(result);
 }catch(error){
  if(token!==generation)return;
  cancelCPU();render();$('status').textContent='Fairy-Stockfishエラー: '+error.message+'。待った・新規対局で再開してください。';
 }
}
function accept(result){decision={...result,alternatives:result.alternatives.map(x=>({...x,label:E.label(s,x.a)}))};commit(result.action,decision);}
function evaluationText(e){return e.type==='cp'?(e.value>=0?'+':'')+e.value+' cp':(e.winner==='sente'?'先手':'後手')+'詰み '+e.moves;}
function showDecision(d){
 if(!d)return 'まだCPUは行動していません。';
 return [d.engine+' / 評価呼び出し '+d.nodes+' 回 / '+d.ms+' ms',
  ...d.alternatives.map((x,i)=>(i+1)+'. '+x.label+'　'+(x.kind==='normal'?evaluationText(x.evaluation)+' / 深さ '+x.depth+' / '+x.pv.join(' '):'変身期待値（CPU視点） '+Math.round(x.value)+'\n'+x.branches.map(b=>'  '+b.piece+' '+(100*b.probability).toFixed(1)+'%: '+evaluationText(b.evaluation)+' / '+b.pv.join(' ')).join('\n'))+(d.mode==='genoh'?' / MP込み '+Math.round(x.value):''))].join('\n');
}
function modeRules(){
 const depth=Number($('depth').value);
 return mode==='normal'?{...genohRules,max:0,recovery:0,initial:0,cost:1,mpValue:0,depth}:{...genohRules,depth};
}
function changeMode(){
 const next=$('mode').value;
 if(records.length&&!confirm('対戦形式を変更して新規対局しますか？')){$('mode').value=mode;return;}
 mode=next;rules=modeRules();reset();
}
function applySettings(){
 const n=Object.fromEntries(Object.keys(genohRules).map(k=>[k,Number($(k).value)]));
 if(![4,8,12].includes(n.depth)||Object.keys(n).some(k=>$(k).value===''||!$(k).checkValidity())||n.initial>n.max||n.recovery>n.max||n.cost>n.max||!Object.values(n).every(Number.isInteger)){$('settingMsg').textContent='MP設定を確認してください。';return;}
 if(records.length&&!confirm('設定を反映し、新規対局しますか？'))return;
 genohRules=n;rules=modeRules();reset();$('settings').open=false;$('settingMsg').textContent='反映済み';
}
