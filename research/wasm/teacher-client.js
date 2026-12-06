// Research only. Browser-local WASM using the pinned npm package.
(function(root){
'use strict';
function parse(lines,turn,count,legalMoves){
  const groups=new Map();
  for(const line of lines){
    const m=line.match(/^info depth (\d+).*?\bmultipv (\d+) score (cp|mate) ([+-]?\d+) (?!lowerbound|upperbound).*?\bpv (.+)$/);
    if(!m)continue;
    const depth=Number(m[1]),rank=Number(m[2]),type=m[3],value=turn*Number(m[4]),pv=m[5].trim().split(/\s+/);
    if(rank<1||rank>count||!legalMoves.includes(pv[0]))continue;
    const g=groups.get(depth)??new Map();
    g.set(rank,{move:pv[0],pv,evaluation:type==='cp'?{type,value}:{type,winner:value>0?'sente':'gote',moves:Math.abs(value)}});
    groups.set(depth,g);
  }
  const depth=[...groups.keys()].sort((a,b)=>b-a).find(d=>groups.get(d).size===count);
  if(!depth)throw Error('WASM: complete MultiPV not received');
  const candidates=Array.from({length:count},(_,i)=>groups.get(depth).get(i+1));
  if(new Set(candidates.map(c=>c.move)).size!==count)throw Error('WASM: duplicate candidates');
  const best=lines.findLast(l=>l.startsWith('bestmove '))?.split(/\s+/)[1];
  if(best!==candidates[0].move)throw Error('WASM: bestmove does not match first candidate');
  return {depth,candidates};
}
class BrowserTeacher{
  constructor(factory){this.factory=factory;this.closed=false;this.engine=null;this.pending=null;}
  async init(){
    if(this.engine)return;
    if(!root.crossOriginIsolated||typeof SharedArrayBuffer!=='function')throw Error('WASM requires isolated shared memory');
    let expired=false,timer;
    const loading=Promise.resolve().then(()=>this.factory()).then(engine=>{
      if(this.closed||expired){engine.terminate();throw Error('WASM startup cancelled');}
      return engine;
    });
    try{this.engine=await Promise.race([loading,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error('WASM startup timeout'));},15000);})]);}
    finally{clearTimeout(timer);}
    this.engine.addMessageListener(message=>{
      for(const line of String(message).split('\n')){
        const p=this.pending;if(!p)continue;
        p.lines.push(line);
        if(p.marker.test(line)){this.pending=null;clearTimeout(p.timer);p.resolve(p.lines);}
      }
    });
    const hello=await this.send(['usi'],/^usiok\s*$/);
    if(!hello.some(l=>l.includes('id name Fairy-Stockfish')&&l.includes('b2e693ef')))throw Error('Unexpected WASM version');
    await this.send(['setoption name UCI_Variant value shogi','setoption name Use NNUE value false','setoption name Threads value 1','setoption name Hash value 1','isready'],/^readyok\s*$/);
  }
  send(commands,marker){
    if(this.closed||!this.engine||this.pending)throw Error('WASM command unavailable');
    return new Promise((resolve,reject)=>{
      const p={lines:[],marker,resolve,reject};
      p.timer=setTimeout(()=>{if(this.pending===p)this.pending=null;reject(Error('WASM command timeout: '+commands.at(-1)));this.close();},30000);
      this.pending=p;
      try{for(const command of commands)this.engine.postMessage(command);}
      catch(e){clearTimeout(p.timer);this.pending=null;reject(e);this.close();}
    });
  }
  async candidates(sfen,turn,legalMoves,depth=8,limit=3){
    if(![1,3].includes(limit))throw Error('Unsupported candidate count');
    if(![4,8,12].includes(depth))throw Error('Unsupported search depth');
    if(this.closed||!legalMoves.length||![1,-1].includes(turn))throw Error('WASM invalid request');
    await this.init();
    const count=Math.min(limit,legalMoves.length);
    await this.send(['usinewgame','isready'],/^readyok\s*$/);
    await this.send(['setoption name MultiPV value '+count,'isready'],/^readyok\s*$/);
    const lines=await this.send(['position sfen '+sfen,'go depth '+depth+' searchmoves '+legalMoves.join(' ')],/^bestmove /);
    return parse(lines,turn,count,legalMoves);
  }
  close(){
    this.closed=true;
    if(this.pending){const p=this.pending;this.pending=null;clearTimeout(p.timer);p.reject(Error('WASM cancelled'));}
    try{this.engine?.terminate();}catch{}
    this.engine=null;
  }
}
root.BrowserTeacher=BrowserTeacher;
if(typeof module!=='undefined')module.exports={BrowserTeacher,parse};
})(globalThis);
