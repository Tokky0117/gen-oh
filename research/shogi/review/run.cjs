const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { Fairy } = require('../fairy.cjs');
const { analyze } = require('../analyze.cjs');
const { advance, evaluator, initial, label, legal, sfen, usi } = require('../engine.cjs');
const { encode, judge } = require('../../move-audit/audit.cjs');

const TEACHER_SHA = '41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
const DEPTH = 8;
const BUDGET = 1000;
const COUNT = 3;
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function annotateLine(state, entry) {
  const labels = [];
  for (const move of entry.pv) {
    const action = legal(state).find(candidate => usi(candidate) === move);
    if (!action) break;
    labels.push(label(state, action));
    state = advance(state, action);
  }
  assert(labels.length && entry.move === entry.pv[0]);
  return { ...entry, label: labels[0], pv_labels: labels, pv_truncated: labels.length !== entry.pv.length };
}

function teacherScore(entry) {
  if (entry.type === 'cp') return { type: 'cp', value: entry.score };
  assert.equal(entry.type, 'mate');
  return { type: 'mate', winner: entry.score > 0 ? 'sente' : 'gote', moves: Math.abs(entry.score) };
}

async function review(fairy, evaluate, game) {
  let state = initial();
  const positions = [];
  const customSide = game.custom_side === 'sente' ? 1 : -1;
  for (const [index, move] of game.moves.entries()) {
    const board = encode(state);
    const action = board.actions.get(move);
    assert(action, `Illegal played move ${move} at ${board.sfen}`);
    const teacher = await fairy.candidates('position sfen '+board.sfen, DEPTH, state.turn, [...board.actions.keys()], COUNT);
    teacher.candidates = teacher.candidates.map(candidate => annotateLine(state, candidate));
    const custom = analyze(state, evaluate, { timeMs: BUDGET, lines: COUNT });
    assert.equal(custom.candidates.length, Math.min(COUNT, board.actions.size), board.sfen);
    const played = teacher.candidates.find(candidate=>candidate.move===move);
    const playedEvaluation = played?.evaluation
      ?? teacherScore(await judge(fairy, board, teacher.depth, move));
    const best = teacher.candidates[0].evaluation;
    const lossCp = best.type==='cp' && playedEvaluation.type==='cp'
      ? Math.max(0, state.turn*(best.value-playedEvaluation.value)) : null;
    positions.push({ ply: state.ply+1, sfen: board.sfen, actor: index<game.opening.length ? 'opening'
      : state.turn===customSide ? 'custom' : 'teacher',
      played: { move, label:label(state,action), teacher_evaluation:playedEvaluation, teacher_loss_cp:lossCp },
      teacher, custom:{ depth:custom.depth,candidates:custom.candidates } });
    state=advance(state, action);
  }
  assert.equal(sfen(state),game.final_sfen);
  return { custom_side:game.custom_side, score:game.score, winner:game.winner,
    reason:game.reason, final_sfen:game.final_sfen, positions };
}

async function main([fairyPath, modelPath, matchPath, output]) {
  assert(fairyPath && modelPath && matchPath && output, 'Usage: run.cjs FAIRY MODEL MATCH OUTPUT');
  const match=JSON.parse(fs.readFileSync(matchPath,'utf8'));
  assert.equal(match.opponent,'fairy');
  assert.equal(sha(fairyPath),TEACHER_SHA);
  assert.equal(sha(modelPath),match.model.sha256);
  const evaluate=evaluator(JSON.parse(fs.readFileSync(modelPath,'utf8')),match.model.label);
  const fairy=new Fairy(fs.realpathSync(fairyPath));
  try {
    await fairy.setup();
    const games=[];
    for (const game of match.match.games) {
      games.push(await review(fairy,evaluate,game));
      console.log(`Reviewed game ${games.length}: ${games.at(-1).positions.length} plies`);
    }
    const report={ model:match.model,teacher:match.teacher,match_settings:match.settings,
      analysis:{ teacher_target_depth:DEPTH,custom_budget_ms:BUDGET,max_candidates:COUNT,score_direction:'sente_positive' },
      games };
    const temp=output+'.tmp';
    fs.writeFileSync(temp,JSON.stringify(report)+'\n');
    fs.renameSync(temp,output);
  } finally { fairy.close(); }
}

main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
