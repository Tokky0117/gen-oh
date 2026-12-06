const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { Fairy } = require('../shogi/fairy.cjs');
const { advance, evaluator, initial, inCheck, legal, sfen, usi } = require('../shogi/engine.cjs');

const THRESHOLDS_CP = [200, 400, 800];
const TEACHER_SHA = '41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
const readJson = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const sha256 = path => createHash('sha256').update(fs.readFileSync(path)).digest('hex');

function encode(state) {
  return { state, sfen: sfen(state), actions: new Map(legal(state).map(action => [usi(action), action])) };
}

async function judge(fairy, board, depth, chosen) {
  if (!board.actions.size) {
    return { type: inCheck(board.state) ? 'mate' : 'no_legal_move', score: -board.state.turn, depth: 0 };
  }
  // Each call starts with an empty hash and the same SFEN-based position context.
  await fairy.reset();
  const moves = chosen || [...board.actions.keys()].join(' ');
  const score = await fairy.search('position sfen ' + board.sfen, `depth ${depth} searchmoves ${moves}`, board.state.turn);
  assert(board.actions.has(score.move) && (!chosen || score.move === chosen), board.sfen);
  assert(score.type === 'mate' || (score.type === 'cp' && score.depth === depth),
    `No exact depth-${depth} score for ${board.sfen}: ${JSON.stringify(score)}`);
  return score;
}

function cpLoss(before, after, side) {
  return before.type === 'cp' && after.type === 'cp' ? side * (before.score - after.score) : null;
}

async function auditGame(fairy, evaluate, game, depth) {
  assert(['sente', 'gote'].includes(game.custom_side));
  assert.deepEqual(game.moves.slice(0, game.opening.length), game.opening);
  let board = encode(initial());
  for (const move of game.opening) {
    const action = board.actions.get(move);
    assert(action, `Invalid opening move ${move} at ${board.sfen}`);
    board = encode(advance(board.state, action));
  }
  let before = await judge(fairy, board, depth);
  const rows = [];
  for (const move of game.moves.slice(game.opening.length)) {
    const action = board.actions.get(move);
    assert(action, `Invalid move ${move} at ${board.sfen}`);
    const side = board.state.turn;
    const afterBoard = encode(advance(board.state, action));
    const after = await judge(fairy, afterBoard, depth);
    const forced = move === before.move ? before : await judge(fairy, board, depth, move);
    const cp = cpLoss(before, after, side);
    const forcedCp = cpLoss(before, forced, side);
    const newMateAgainst = after.type === 'mate' && after.score * side < 0
      && !(before.type === 'mate' && before.score * side < 0);
    const missedMate = before.type === 'mate' && before.score * side > 0
      && !(after.type === 'mate' && after.score * side > 0);
    rows.push({ ply: afterBoard.state.ply, actor: side === (game.custom_side === 'sente' ? 1 : -1) ? 'custom' : 'teacher',
      move, sfen: board.sfen, teacher_before: before, teacher_after: after, teacher_forced: forced,
      custom_static_before: evaluate(board.state), custom_static_after: evaluate(afterBoard.state),
      loss_cp: cp, same_root_loss_cp: forcedCp, new_mate_against: newMateAgainst, missed_mate: missedMate });
    board = afterBoard;
    before = after;
  }
  assert.equal(board.sfen, game.final_sfen);
  return rows;
}

function summarize(rows) {
  const numeric = rows.filter(row => row.loss_cp !== null);
  const thresholds = THRESHOLDS_CP.map(cp => {
    const cases = numeric.filter(row => row.loss_cp >= cp);
    return { cp, n: cases.length, rate: numeric.length ? Number((cases.length / numeric.length).toFixed(4)) : null,
      confirmed_same_root: cases.filter(row => row.same_root_loss_cp >= cp).length,
      forced_mate_against: cases.filter(row => row.teacher_forced.type === 'mate' && (row.teacher_forced.score > 0)
        !== row.sfen.includes(' b ')).length };
  });
  return { moves: rows.length, numeric_pairs: numeric.length, thresholds,
    new_mate_against: rows.filter(row => row.new_mate_against).length,
    missed_mate: rows.filter(row => row.missed_mate).length,
    examples: numeric.filter(row => row.loss_cp >= THRESHOLDS_CP[0])
      .sort((a, b) => b.loss_cp - a.loss_cp).slice(0, 3) };
}

async function main() {
  const { values } = parseArgs({ options: {
    fairy: { type: 'string' }, model: { type: 'string' }, match: { type: 'string' },
    output: { type: 'string' }, depth: { type: 'string', default: '8' }, limit: { type: 'string' },
  } });
  for (const name of ['fairy', 'model', 'match', 'output']) assert(values[name], `Missing --${name}`);
  const depth = Number(values.depth);
  const match = readJson(values.match);
  assert(!match.opponent || match.opponent === 'fairy', 'Move audit expects a match against Fairy-Stockfish');
  const limit = Number(values.limit ?? match.match.n);
  assert(Number.isSafeInteger(depth) && depth > 0 && Number.isSafeInteger(limit) && limit > 0);
  assert.equal(sha256(values.fairy), TEACHER_SHA);
  assert.equal(sha256(values.model), match.model.sha256);
  assert.equal(match.match.games.length, match.match.n, 'The input must contain the full match record');
  const evaluate = evaluator(readJson(values.model), match.model.label);
  const fairy = new Fairy(fs.realpathSync(values.fairy));
  try {
    await fairy.setup();
    const games = [];
    for (const [index, game] of match.match.games.slice(0, limit).entries()) {
      const moves = await auditGame(fairy, evaluate, game, depth);
      games.push({ game: index + 1, custom_side: game.custom_side, opening: game.opening, moves });
      console.log(`Audited game ${index + 1}: ${moves.length} moves`);
    }
    const all = games.flatMap(game => game.moves.map(move => ({ game: game.game, ...move })));
    const summary = Object.fromEntries(['custom', 'teacher'].map(actor => [actor,
      summarize(all.filter(move => move.actor === actor))]));
    const report = { settings: { reference_depth: depth, thresholds_cp: THRESHOLDS_CP,
      adjudication: 'fixed_depth_fresh_hash_sfen', score_direction: 'sente_positive' },
    teacher: match.teacher, model: match.model, benchmark_settings: match.settings,
    games_audited: games.length, moves_audited: all.length, summary, games };
    const temporary = values.output + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(report, null, 2) + '\n');
    fs.renameSync(temporary, values.output);
  } finally {
    fairy.close();
  }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { encode, judge };
