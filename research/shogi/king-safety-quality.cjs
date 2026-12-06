const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { encode, judge } = require('../move-audit/audit.cjs');
const { evaluator, fromSfen, search, usi } = require('./engine.cjs');
const { withKingSafety } = require('./king-safety.cjs');
const { Fairy } = require('./fairy.cjs');
const fixture = require('./budget-positions.json');

const ARMS = [
  { name: 'baseline_1500ms', timeMs: 1500, choose: search },
  { name: 'baseline_3000ms', timeMs: 3000, choose: search },
  { name: 'safety_1500ms', timeMs: 1500, choose: (state, evaluate, settings) => search(state, withKingSafety(evaluate), settings) },
];
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main([fairyPath, modelPath, output, sample = '1']) {
  assert(fairyPath && modelPath && output && ['1', '2'].includes(sample),
    'Usage: king-safety-quality.cjs FAIRY MODEL OUTPUT [1|2]');
  const teacherSha = '41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
  assert.equal(sha(fairyPath), teacherSha);
  assert.equal(sha(modelPath), fixture.model_sha256);
  const evaluate = evaluator(JSON.parse(fs.readFileSync(modelPath, 'utf8')), 'search');
  const positions = Array.from({length:24},(_,i)=>Number(sample)+Math.floor(i*fixture.positions.length/24));
  assert.equal(new Set(positions).size,24);
  assert(positions.every(i=>i>=0&&i<fixture.positions.length));
  const settings = { maxDepth: 12, quietDepth: 1, historyOrder: true };
  const referee = new Fairy(fs.realpathSync(fairyPath));
  const rows = [];
  try {
    await referee.setup();
    for (const arm of ARMS) arm.choose(fromSfen(fixture.positions[0]), evaluate, { ...settings, timeMs: 100 });
    for (const [index, position] of positions.entries()) {
      const state = fromSfen(fixture.positions[position]);
      const board = encode(state);
      const reference = await judge(referee, board, 8);
      const forcedByMove = new Map([[reference.move, reference]]);
      for (let offset=0;offset<ARMS.length;offset++) {
        const arm = ARMS[(index+offset)%ARMS.length];
        const start = performance.now();
        const decision = arm.choose(state, evaluate, { ...settings, timeMs: arm.timeMs });
        const elapsed = performance.now()-start;
        const move = usi(decision.action);
        assert(board.actions.has(move));
        if (!forcedByMove.has(move)) forcedByMove.set(move, await judge(referee, board, 8, move));
        const forced = forcedByMove.get(move);
        const lossCp = reference.type==='cp' && forced.type==='cp' ? state.turn*(reference.score-forced.score) : null;
        const mate = s => s.type==='mate' ? Math.sign(state.turn*s.score) : 0;
        rows.push({position:position+1,arm:arm.name,move,depth:decision.depth,teacher_reference:reference,teacher_forced:forced,elapsed_ms:Number(elapsed.toFixed(1)),
          loss_cp:lossCp,new_mate_against:mate(forced)<0 && mate(reference)>=0,
          missed_mate:mate(reference)>0 && mate(forced)<=0});
      }
      if((index+1)%6===0) console.log(`Compared ${index+1}/${positions.length} positions`);
    }
  } finally { referee.close(); }
  const summary = Object.fromEntries(ARMS.map(arm=>{
    const sample=rows.filter(row=>row.arm===arm.name);
    const numeric=sample.filter(row=>row.loss_cp!==null);
    return [arm.name,{ budget_ms:arm.timeMs,n:sample.length,numeric_pairs:numeric.length,
      loss_400cp:numeric.filter(row=>row.loss_cp>=400).length,
      loss_800cp:numeric.filter(row=>row.loss_cp>=800).length,
      mean_loss_cp: numeric.length ? Math.round(numeric.reduce((s,row)=>s+Math.max(0,row.loss_cp),0)/numeric.length) : null,
      new_mate_against:sample.filter(row=>row.new_mate_against).length,
      missed_mate:sample.filter(row=>row.missed_mate).length,
      depth_3_or_more:sample.filter(row=>row.depth>=3).length }];
  }));
  const temp=output+'.tmp';
  fs.writeFileSync(temp,JSON.stringify({model_sha256:fixture.model_sha256,teacher_sha256:teacherSha,teacher_depth:8,
    fixture_run:fixture.workflow_run,sample:Number(sample),settings,summary,rows},null,2)+'\n');
  fs.renameSync(temp,output);
  console.log('quality-summary',JSON.stringify({sample:Number(sample),summary}));
  for(const row of rows)console.log('quality-row',JSON.stringify({sample:Number(sample),...row}));
}

main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
