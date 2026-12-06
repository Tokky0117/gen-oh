// Test the learned leaf evaluators in a research-only GEN-OH expectiminimax search.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const readline = require('node:readline');
const { performance } = require('node:perf_hooks');
const { engine, sfen } = require('./positions.cjs');

const PIECES = ['P', 'L', 'N', 'S', 'G', 'B', 'R', 'K',
  '+P', '+L', '+N', '+S', '+B', '+R'];
const HAND_OFFSET = PIECES.length * 82;
const TEMPO = HAND_OFFSET + 7;
const WIDTH = TEMPO + 1;
const DEPTH = 2;
const NORMAL_WIDTH = 4;
const MAGIC_WIDTH = 2;
const TERMINAL_SCORE = 10000;
const LIMIT = 128;

function fromRow(row) {
  const [grid, turn, hold, move] = row.sfen.split(' ');
  const board = [];
  for (const [token] of grid.matchAll(/\+?[a-z]|[1-9]/gi)) {
    if (/^[1-9]$/.test(token)) board.push(...Array(Number(token)).fill(0));
    else board.push((PIECES.indexOf(token.toUpperCase()) + 1) *
      (token === token.toUpperCase() ? 1 : -1));
  }
  const hands = [Array(7).fill(0), Array(7).fill(0)];
  for (const [, count, piece] of hold.matchAll(/(\d*)([PLNSGBR])/gi)) {
    hands[piece === piece.toUpperCase() ? 0 : 1][PIECES.indexOf(piece.toUpperCase())] =
      Number(count || 1);
  }
  assert.equal(board.length, 81);
  const position = { board, turn: turn === 'b' ? 1 : -1, hands, mp: row.mp, ply: Number(move) - 1 };
  assert.equal(sfen(position), row.sfen);
  return position;
}

function evaluator(model, label) {
  assert.equal(model.format, 1);
  assert.deepEqual(model.pieces, PIECES);
  const weights = model.weights[label];
  assert(weights.length === WIDTH && weights.every(Number.isFinite));
  return state => {
    let value = state.turn * weights[TEMPO];
    for (let square = 0; square < 81; square++) {
      const id = state.board[square];
      if (!id) continue;
      const piece = Math.abs(id) - 1;
      const relative = id > 0 ? square : 80 - square;
      value += Math.sign(id) * (weights[piece] + weights[PIECES.length + piece * 81 + relative]);
    }
    for (let i = 0; i < 7; i++) value += (state.hands[0][i] - state.hands[1][i]) * weights[HAND_OFFSET + i];
    return value;
  };
}

function average(states, fn) {
  return states.reduce((sum, state) => sum + fn(state), 0) / states.length;
}

function search(root, evaluate) {
  const rules = engine.DEFAULT;
  let nodes = 0;
  let magicActions = 0;
  function visit(state, depth) {
    nodes++;
    if (!depth) {
      const terminal = engine.terminal(state, rules);
      return terminal === null ? Math.max(-9999, Math.min(9999, evaluate(state))) : terminal * TERMINAL_SCORE;
    }
    const legal = engine.legal(state, rules);
    if (!legal.length) return engine.check(state.board, state.turn) ? -state.turn * TERMINAL_SCORE : 0;
    const ranked = legal.map(action => {
      const next = engine.outcomes(state, action, rules);
      return { action, next, order: state.turn * average(next, engine.evaluate) };
    }).sort((a, b) => b.order - a.order);
    const selected = [...ranked.filter(x => x.action.kind !== 'magic').slice(0, NORMAL_WIDTH),
      ...ranked.filter(x => x.action.kind === 'magic').slice(0, MAGIC_WIDTH)];
    let best;
    for (const { action, next } of selected) {
      if (action.kind === 'magic') magicActions++;
      const value = average(next, child => visit(child, depth - 1));
      if (!best || state.turn * value > state.turn * best.value) best = { action, value };
    }
    return state === root ? best : best.value;
  }
  return { ...visit(root, DEPTH), nodes, magicActions };
}

async function main([labels, modelPath, reportPath]) {
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const names = ['static', 'search'];
  const evaluators = Object.fromEntries(names.map(name => [name, evaluator(model, name)]));
  const results = Object.fromEntries(names.map(name => [name,
    { mae: 0, squared: 0, agree: 0, nodes: 0, magic: 0, ms: 0 }]));
  let n = 0;
  let actionAgreement = 0;
  const input = fs.createReadStream(labels);
  try {
    for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) {
      const row = JSON.parse(line);
      if (row.reference == null || row.static == null || row.search == null) continue;
      const position = fromRow(row);
      const actions = [];
      for (const name of names) {
        const start = performance.now();
        const decision = search(position, evaluators[name]);
        const result = results[name];
        result.ms += performance.now() - start;
        assert(decision.action && Number.isFinite(decision.value));
        assert(engine.legal(position).some(action => JSON.stringify(action) === JSON.stringify(decision.action)));
        actions.push(JSON.stringify(decision.action));
        const error = decision.value - row.reference;
        result.mae += Math.abs(error);
        result.squared += error ** 2;
        result.agree += Number(Math.sign(decision.value) === Math.sign(row.reference));
        result.nodes += decision.nodes;
        result.magic += decision.magicActions;
      }
      actionAgreement += Number(actions[0] === actions[1]);
      if (++n >= LIMIT) break;
    }
  } finally {
    input.destroy();
  }
  assert.equal(n, LIMIT);
  assert(results.static.magic > 0 && results.search.magic > 0);
  const mean = total => Number((total / n).toFixed(3));
  report.genoh_search = {
    n, depth: DEPTH, normal_width: NORMAL_WIDTH, magic_width: MAGIC_WIDTH,
    terminal_score: TERMINAL_SCORE, mp_score_weight: 0, same_action: actionAgreement,
    vs_teacher_depth_6: Object.fromEntries(names.map(name => {
      const r = results[name];
      return [name, { mae_cp: mean(r.mae), rmse_cp: Number(Math.sqrt(r.squared / n).toFixed(3)),
        sign_agreement: mean(r.agree), mean_nodes: mean(r.nodes), magic_actions: r.magic,
        mean_ms: mean(r.ms) }];
    })),
  };
  const temporary = reportPath + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(report, null, 2) + '\n');
  fs.renameSync(temporary, reportPath);
  console.log(JSON.stringify(report.genoh_search, null, 2));
}

main(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
