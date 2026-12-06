const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {performance}=require('node:perf_hooks');
const {build}=require('./build.cjs');
function harness(enabled,fetch){
  const page=build(enabled);
  const code=page.match(/const workerSource=(.*);\nconst registry=/)[1];
  const source=JSON.parse(code);
  const messages=[];
  const self={postMessage:m=>messages.push(m)};
  const context={self,performance,fetch};
  // Worker globalThis and self are the same object in browsers.
  context.postMessage=self.postMessage;context.self=context;
  vm.createContext(context);vm.runInContext(source,context);
  return {messages,send:data=>context.onmessage({data})};
}
test('custom model selection and legal CPU response on both sides',async()=>{
  for(const [model,human] of [['1m',1],['10k',-1],['100k',1],['tactical',1],['safety',1]]){
    const h=harness(false);
    await h.send({type:'start',model,human,budget:500});
    assert.equal(h.messages[0].type,'ready');
    if(human===1)await h.send({type:'turn',move:'7g7f'});
    const last=h.messages.at(-1);
    assert.equal(last.type,'cpu',last.message);
    assert.equal(last.config.model,model);
    assert.equal(last.state.turn,human);
    assert(last.decision.move&&last.decision.candidates.every(c=>c.pv[0]===c.move));
  }
});
test('teacher selection is blocked on public build and routes through local bridge',async()=>{
  const blocked=harness(false);await blocked.send({type:'start',model:'teacher',human:-1,budget:1500});
  assert.equal(blocked.messages.at(-1).type,'error');
  let request;
  const h=harness(true,async(url,options)=>{request={url,body:JSON.parse(options.body)};return {ok:true,json:async()=>({depth:8,candidates:[{move:'7g7f',pv:['7g7f','3c3d'],evaluation:{type:'cp',value:90}}]})};});
  await h.send({type:'start',model:'teacher',human:-1,budget:1500,teacherUrl:'http://127.0.0.1:8765/api/teacher'});
  assert.deepEqual(request.body.moves,[]);
  assert.equal(h.messages.at(-1).type,'cpu');
  assert.equal(h.messages.at(-1).decision.move,'7g7f');
});
