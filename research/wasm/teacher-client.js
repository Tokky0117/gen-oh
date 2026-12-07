// Browser-local Fairy-Stockfish WASM (pinned upstream version).
(function(root){
'use strict';
// bestmove is the authoritative final decision; info lines are analysis snapshots.
function parse(lines,turn,count,legalMoves){
  const best=lines.findLast(l=>/^bestmove\s+/.test(l.trim()))?.trim().split(/\s+/)[1];
  if(!best||!legalMoves.includes(best))throw Error('WASM: illegal or missing bestmove: '+best);
  const groups=new Map(),byMove=new Map();
  for(const raw of lines){
    const line=raw.trim();
    const m=line.match(/^info depth (\d+).*?\bmultipv (\d+) score (cp|mate) ([+-]?\d+)\s+(?!lowerbound\b|upperbound\b).*?\bpv (.+)$/);
    if(!m)continue;
    const depth=Number(m[1]),rank=Number(m[2]),type=m[3],value=turn*Number(m[4]),pv=m[5].trim().split(/\s+/);
    if(rank<1||rank>count||!legalMoves.includes(pv[0]))continue;
    const c={move:pv[0],pv,depth,evaluation:type==='cp'?{type,value}:{type,winner:value>0?'sente':'gote',moves:Math.abs(value)}};
    const g=groups.get(depth)??new Map();g.set(rank,c);groups.set(depth,g);
    const prev=byMove.get(c.move);if(!prev||depth>=prev.depth)byMove.set(c.move,c);
  }
  const depths=[...groups.keys()].sort((a,b)=>b-a);
  const complete=depths.find(d=>groups.get(d).size===count&&new Set([...groups.get(d).values()].map(c=>c.move)).size===count);
  const ranked=complete===undefined?[]:Array.from({length:count},(_,i)=>groups.get(complete).get(i+1));
  const primary=byMove.get(best)||null;
  const candidates=[...(primary?[primary]:[]),...ranked.filter(c=>c.move!==best)].slice(0,count);
  return {bestmove:best,depth:primary?.depth??0,candidates,primary,analysisMismatch:ranked[0]?.move!==best,analysisDepth:complete??0};
}
class BrowserTeacher{
  constructor(factory,{hash=1,variant='shogi'}={}){if(!['shogi','chess'].includes(variant))throw Error('Invalid variant');this.variant=variant;this.positionPrefix=variant==='chess'?'position fen ':'position sfen ';this.newGame=variant==='chess'?'ucinewgame':'usinewgame';if(![1,16,32].includes(hash))throw Error('Invalid hash size');this.hash=hash;this.factory=factory;this.closed=false;this.engine=null;this.pending=null;}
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
    const hello=await this.send([this.variant==='chess'?'uci':'usi'],this.variant==='chess'?/^uciok\s*$/:/^usiok\s*$/);
    if(!hello.some(l=>l.includes('id name Fairy-Stockfish')&&l.includes('b2e693ef')))throw Error('Unexpected WASM version');
    await this.send(['setoption name UCI_Variant value '+this.variant,'setoption name Use NNUE value false','setoption name Threads value 1','setoption name Hash value '+this.hash,'setoption name Skill Level value 20','setoption name UCI_LimitStrength value false',this.newGame,'isready'],/^readyok\s*$/);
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
  // Normal shogi: single-PV play, then independent, full-strength analysis.
  async play(sfen,turn,legalMoves,history,profile){
    if(this.closed||!legalMoves.length||![1,-1].includes(turn)||!history||!Number.isInteger(profile.skill)||profile.skill<0||profile.skill>20||![300,700,1500,3000,6000].includes(profile.ms))throw Error('Invalid play request');
    await this.init();
    const position=this.positionPrefix+history.initial+(history.moves.length?' moves '+history.moves.join(' '):'');
    await this.send(['setoption name Skill Level value '+profile.skill,'setoption name MultiPV value 1','isready'],/^readyok\s*$/);
    const begin=performance.now(),lines=await this.send([position,'go movetime '+profile.ms],/^bestmove\s+/),elapsed=Math.round(performance.now()-begin);
    const chosen=parse(lines,turn,1,legalMoves);
    const stats={skill:profile.skill,budgetMs:profile.ms,elapsedMs:elapsed,hashMiB:this.hash,multiPV:1,depth:0,nodes:0};
    for(const l of lines){
      const d=l.match(/^info depth (\d+)/),n=l.match(/\bnodes (\d+)/);
      if(d)stats.depth=Math.max(stats.depth,Number(d[1]));if(n)stats.nodes=Math.max(stats.nodes,Number(n[1]));
    }
    // Never change the move because a separate analysis prefers another one.
    const count=Math.min(3,legalMoves.length);
    await this.send(['setoption name Skill Level value 20','setoption name MultiPV value '+count,'isready'],/^readyok\s*$/);
    const analysisLines=await this.send([position,'go movetime 500'],/^bestmove\s+/);
    const analysis=parse(analysisLines,turn,count,legalMoves);
    let primary=chosen.primary||analysis.candidates.find(c=>c.move===chosen.bestmove);
    if(!primary){
      await this.send(['setoption name MultiPV value 1','isready'],/^readyok\s*$/);
      const scored=parse(await this.send([position,'go movetime 500 searchmoves '+chosen.bestmove],/^bestmove\s+/),turn,1,[chosen.bestmove]);
      primary=scored.primary;
    }
    // A missing exact evaluation is not a reason to reject a legal final move.
    primary=primary||{move:chosen.bestmove,pv:[],depth:0,evaluation:null};
    return {bestmove:chosen.bestmove,depth:primary.depth,candidates:[primary,...analysis.candidates.filter(c=>c.move!==chosen.bestmove)].slice(0,3),search:stats,analysisMismatch:analysis.bestmove!==chosen.bestmove};
  }
  async candidates(sfen,turn,legalMoves,depth=8,limit=3,options={}){
    if(![1,3].includes(limit))throw Error('Unsupported candidate count');
    if(![2,3,4,6,8,10,12].includes(depth))throw Error('Unsupported search depth');
    if(this.closed||!legalMoves.length||![1,-1].includes(turn))throw Error('WASM invalid request');
    await this.init();
    const count=Math.min(limit,legalMoves.length);
    if(!options.history)await this.send([this.newGame,'isready'],/^readyok\s*$/);
    await this.send(['setoption name MultiPV value '+count,'isready'],/^readyok\s*$/);
    const position=options.history?this.positionPrefix+options.history.initial+(options.history.moves.length?' moves '+options.history.moves.join(' '):''):this.positionPrefix+sfen;
    const go='go depth '+depth+(options.history?'':' searchmoves '+legalMoves.join(' '));
    const lines=await this.send([position,go],/^bestmove\s+/);
    const result=parse(lines,turn,count,legalMoves);
    if(!result.primary){
      // Missing exact score for the chosen move: evaluate THAT move, not a different one.
      await this.send(['setoption name MultiPV value 1','isready'],/^readyok\s*$/);
      const retry=await this.send([position,'go depth '+depth+' searchmoves '+result.bestmove],/^bestmove\s+/);
      const evaluated=parse(retry,turn,1,[result.bestmove]);
      if(!evaluated.primary)throw Error('WASM: no exact evaluation for bestmove '+result.bestmove);
      result.primary=evaluated.primary;result.depth=evaluated.primary.depth;
      result.candidates=[evaluated.primary,...result.candidates].slice(0,count);
      result.evaluationRetried=true;
    }
    return result;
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
