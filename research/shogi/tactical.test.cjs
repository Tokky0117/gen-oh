const assert = require('node:assert/strict');
const test = require('node:test');
const { advance, evaluator, fromSfen, initial, legal, search, usi } = require('./engine.cjs');
const { searchTactical } = require('./tactical.cjs');
const { analyze } = require('./analyze.cjs');
const model = require('../pretrain/models/1m.json');
const { match } = require('../results/shogi-1m-games.json');

test('candidate lines are distinct, scored, and replay legally for both sides', () => {
  const evaluate = evaluator(model, 'search');
  const state = initial();
  const after = advance(state, legal(state).find(move => usi(move) === '7g7f'));
  for (const root of [state, after]) {
    const result = analyze(root, evaluate, { timeMs: 500, lines: 3 });
    assert.equal(result.score_direction, 'sente_positive');
    assert(result.depth >= 1);
    assert.equal(result.candidates.length, 3);
    assert.equal(new Set(result.candidates.map(x => x.move)).size, 3);
    let previous = Infinity;
    for (const candidate of result.candidates) {
      assert.equal(candidate.pv[0], candidate.move);
      assert.equal(candidate.pv_labels[0], candidate.label);
      assert.equal(candidate.pv_labels.length, candidate.pv.length);
      assert.equal(candidate.evaluation.type, 'cp');
      const oriented = root.turn * candidate.evaluation.value;
      assert(oriented <= previous);
      previous = oriented;
      let cursor = root;
      for (const move of candidate.pv) {
        const action = legal(cursor).find(action => usi(action) === move);
        assert(action, move);
        cursor = advance(cursor, action);
      }
    }
  }
});

test('incremental scores match full scores through moves, captures, promotions and drops', () => {
  const evaluate = evaluator(model, 'search');
  const seen = new Set();
  for (const { moves } of match.games.slice(0, 4)) {
    let state = initial();
    for (const move of moves) {
      const action = legal(state).find(candidate => usi(candidate) === move);
      const child = advance(state, action);
      seen.add(action.kind);
      if (action.promote) seen.add('promotion');
      if (action.kind === 'move' && state.board[action.dst]) seen.add('capture');
      assert(Math.abs(evaluate.after(state, action, child, evaluate(state)) - evaluate(child)) < 1e-8);
      state = child;
    }
  }
  assert.deepEqual(seen, new Set(['move', 'capture', 'promotion', 'drop']));
});

test('search with transpositions preserves full-width values with tactical continuation disabled', () => {
  const evaluate = evaluator(model, 'search');
  const options = { maxDepth: 3, quietDepth: 0 };
  let state = initial();
  for (const move of match.games[1].moves.slice(0, 36)) {
    state = advance(state, legal(state).find(candidate => usi(candidate) === move));
    if (state.ply % 12 === 0) {
      const baseline = search(state, evaluate, options);
      const tactical = searchTactical(state, evaluate, options);
      assert.equal(tactical.depth, baseline.depth);
      assert(Math.abs(tactical.value - baseline.value) < 1e-8);
    }
  }
});

test('isolated optimizations preserve baseline search values at fixed depth', () => {
  const evaluate = evaluator(model, 'search');
  const settings = { maxDepth: 3, quietDepth: 1 };
  const { positions } = require('./budget-positions.json');
  for (const index of [0, 13, 34, 51]) {
    const state = fromSfen(positions[index]);
    const baseline = search(state, evaluate, settings);
    for (const flags of [{ incremental: true }, { cache: true }, { incremental: true, cache: true }]) {
      const result = search(state, evaluate, { ...settings, ...flags });
      assert.equal(result.depth, baseline.depth);
      assert(Math.abs(result.value - baseline.value) < 1e-8, positions[index]);
      assert(legal(state).some(action => usi(action) === usi(result.action)));
    }
  }
});
