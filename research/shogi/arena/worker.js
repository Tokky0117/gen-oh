const assert=(truth,message)=>{if(!truth)throw Error(message||'Validation failed');};
assert.equal=(a,b)=>assert(a===b);
assert.deepEqual=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
const deps={'node:assert/strict':assert,'node:perf_hooks':{performance},'../pretrain/positions.cjs':{engine:self.Shogi,sfen}};
const engineModule={exports:{}};loadEngine(name=>deps[name],engineModule);
const e=engineModule.exports;
const tacticalModule={exports:{}};loadTactical(name=>name==='./engine.cjs'?e:deps[name],tacticalModule);
const safetyModule={exports:{}};loadSafety(safetyModule);
const {searchTactical}=tacticalModule.exports,{withKingSafety}=safetyModule.exports;
const {advance,evaluator,initial,legal,recordPosition,search,usi,label,MATE}=e;
const allowedBudgets=[500,1500,3000,5000];
let match,history,moves,end,config,running=false,teacherReply=null,requestId=0;
const score=v=>Math.abs(v)>MATE-1000?{type:'mate',winner:v>0?'sente':'gote',plies:MATE-Math.abs(v)}:{type:'cp',value:Math.round(v)};
function annotate(state,pv){
  let cursor=state;const labels=[],verified=[];
  for(const move of pv){
    const action=legal(cursor).find(a=>usi(a)===move);
    if(!action)break;
    labels.push(label(cursor,action));verified.push(move);cursor=advance(cursor,action);
  }
  return {pv:verified,pv_labels:labels,pv_truncated:verified.length!==pv.length};
}
function currentActions(){
  if(end)return [];
  const actions=legal(match);
  if(!actions.length)end={winner:-match.turn,reason:'no_legal_moves'};
  return actions;
}
function send(type,detail={}){
  const actions=currentActions();
  self.postMessage({type,state:match,actions,end,config:{model:config.model,budget:config.budget,human:config.human},moves:moves.slice(),...detail});
}
function play(action){
  const move=usi(action),notation=label(match,action);
  match=advance(match,action);
  moves.push(move);
  end=recordPosition(history,match);
  return {move,label:notation};
}
async function decide(){
  const actions=currentActions();
  if(end)return;
  const state=match;
  const start=performance.now();
  let action,evaluation,depth,candidates=[],analysisLabel,actual;
  if(config.model==='teacher'){
    let result;
    if(teacherMode==='wasm'){
      const id=++requestId;
      result=await new Promise((resolve,reject)=>{
        teacherReply={id,resolve,reject};
        self.postMessage({type:'teacher-request',id,sfen:sfen(state),turn:state.turn,legalMoves:actions.map(usi)});
      });
    }else{
      const response=await fetch(config.teacherUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({moves})});
      result=await response.json();
      assert(response.ok,result.error||'教師AIに接続できません');
    }
    assert(result.candidates?.length,'教師AIの候補がありません');
    candidates=result.candidates.map(c=>({...c,...annotate(state,c.pv)}));
    actual=candidates[0];
    action=actions.find(a=>usi(a)===actual.move);
    assert(action,'教師AIの着手が合法ではありません');
    evaluation=actual.evaluation;depth=result.depth;analysisLabel=teacherMode==='wasm'?'WASM教師AI候補（b2e693ef・深さ8上限）':'教師AIの実戦候補（深さ8上限）';
  }else{
    const ev=config.evaluate;
    const options={maxDepth:12,quietDepth:1,timeMs:config.budget};
    if(config.model==='tactical'){
      const result=searchTactical(state,ev,{...options,historyOrder:true,lines:3});
      action=result.action;depth=result.depth;evaluation=result.depth?score(result.value):null;
      candidates=(result.candidates||[]).map(c=>({move:usi(c.action),label:label(state,c.action),evaluation:score(c.value),...annotate(state,c.pv.map(usi))}));
      analysisLabel='自作AI・新探索の実戦候補';
    }else{
      const result=search(state,ev,options);
      action=result.action;depth=result.depth;evaluation=result.depth?score(result.value):null;
      const analysis=searchTactical(state,ev,{...options,timeMs:1000,historyOrder:true,lines:3});
      candidates=(analysis.candidates||[]).map(c=>({move:usi(c.action),label:label(state,c.action),evaluation:score(c.value),...annotate(state,c.pv.map(usi))}));
      analysisLabel='参考：別の1秒候補解析（実戦探索と異なる）';
    }
  }
  assert(action&&actions.some(a=>usi(a)===usi(action)),'CPUの着手が合法ではありません');
  const chosen=play(action);
  send('cpu',{decision:{...chosen,evaluation,depth,candidates,analysisLabel,elapsedMs:Math.round(performance.now()-start)}});
}
self.onmessage=async({data})=>{
  if(data.type==='teacher-response'){
    if(teacherReply?.id===data.id){const p=teacherReply;teacherReply=null;if(data.error)p.reject(Error(data.error));else p.resolve(data.result);}
    return;
  }
  if(running)return;
  running=true;
  try{
    if(data.type==='start'){
      assert([1,-1].includes(data.human),'Invalid side');
      assert(allowedBudgets.includes(data.budget),'Invalid budget');
      assert(data.model==='teacher'||Object.hasOwn(modelRegistry,data.model),'Unknown CPU model');
      assert(data.model!=='teacher'||(teacherEnabled&&(teacherMode==='wasm'||typeof data.teacherUrl==='string')),'教師AIはローカル研究版のみ利用できます');
      config={model:data.model,human:data.human,budget:data.budget,teacherUrl:data.teacherUrl};
      if(data.model!=='teacher'){
        const spec=modelRegistry[data.model];
        const base=evaluator(spec.model,'search');
        config.evaluate=spec.safety?withKingSafety(base):base;
      }
      match=initial();history=[];moves=[];end=recordPosition(history,match);
      send('ready');
      if(match.turn!==config.human)await decide();
    }else if(data.type==='turn'){
      assert(match&&match.turn===config.human&&!end,'Invalid turn');
      const action=legal(match).find(a=>usi(a)===data.move);
      assert(action,'Illegal move');
      const chosen=play(action);
      send('human',{decision:chosen});
      if(!end)await decide();
    }
  }catch(error){self.postMessage({type:'error',message:String(error.message||error)});}
  finally{running=false;}
};
