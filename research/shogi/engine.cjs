const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { engine, sfen } = require('../pretrain/positions.cjs');

const PIECES = ['P', 'L', 'N', 'S', 'G', 'B', 'R', 'K', '+P', '+L', '+N', '+S', '+B', '+R'];
const RULES = { max: 0, recovery: 0, initial: 0, cost: 1 };
const HAND_OFFSET = PIECES.length * 82;
const MATE = 100000;
const TIME_LIMIT = Symbol('search deadline');

const initial = () => engine.initial(RULES);
const legal = state => engine.legal(state, RULES);
const advance = (state, action) => engine.outcomes(state, action, RULES)[0];
const inCheck = state => engine.check(state.board, state.turn);
const hasLegal = state => engine.terminal(state, RULES) === null;
const square = index => `${9 - index % 9}${'abcdefghi'[Math.floor(index / 9)]}`;
const usi = action => action.kind === 'drop'
  ? `${PIECES[action.piece - 1]}*${square(action.dst)}`
  : square(action.src) + square(action.dst) + (action.promote ? '+' : '');

function pawnDropMate(state, move) {
  const match = move.match(/^P\*([1-9])([a-i])$/);
  if (!match) return false;
  const dst = (match[2].charCodeAt(0) - 97) * 9 + 9 - Number(match[1]);
  const child = advance(state, { kind: 'drop', piece: 1, dst });
  return !engine.check(child.board, state.turn) && inCheck(child) && !legal(child).length;
}

function evaluator(model, label) {
  assert.equal(model.format, 1);
  assert.equal(model.score, 'sente_cp');
  assert.deepEqual(model.pieces, PIECES);
  const weights = model.weights[label];
  assert(weights.length === HAND_OFFSET + 8 && weights.every(Number.isFinite));
  function contribution(id, squareIndex) {
    const piece = Math.abs(id) - 1;
    const relative = id > 0 ? squareIndex : 80 - squareIndex;
    return Math.sign(id) * (weights[piece] + weights[PIECES.length + piece * 81 + relative]);
  }
  const evaluate = state => {
    let value = state.turn * weights[HAND_OFFSET + 7];
    for (let squareIndex = 0; squareIndex < 81; squareIndex++) {
      const id = state.board[squareIndex];
      if (!id) continue;
      value += contribution(id, squareIndex);
    }
    for (let i = 0; i < 7; i++) {
      value += (state.hands[0][i] - state.hands[1][i]) * weights[HAND_OFFSET + i];
    }
    return value;
  };
  evaluate.after = (state, action, child, value) => {
    const { src, dst } = action;
    let result = value - 2 * state.turn * weights[HAND_OFFSET + 7] + contribution(child.board[dst], dst);
    if (action.kind === 'move') result -= contribution(state.board[src], src);
    if (state.board[dst]) result -= contribution(state.board[dst], dst);
    if (action.kind === 'drop' || state.board[dst]) {
      const side = state.turn === 1 ? 0 : 1;
      for (let i = 0; i < 7; i++) {
        result += state.turn * (child.hands[side][i] - state.hands[side][i]) * weights[HAND_OFFSET + i];
      }
    }
    return result;
  };
  return evaluate;
}

function search(root, evaluate, { maxDepth, timeMs = Infinity, quietDepth }) {
  const deadline = performance.now() + timeMs;
  let nodes = 0;
  const actions = legal(root);
  if (!actions.length) return { action: null, value: -MATE * root.turn, depth: 0, nodes };
  const fallback = { action: actions[0], value: evaluate(root), depth: 0 };

  function guard() {
    if (performance.now() >= deadline) throw TIME_LIMIT;
  }

  function rank(state, candidates, preferred) {
    return candidates.map(action => {
      guard();
      const child = advance(state, action);
      return { action, child, order: action === preferred ? Infinity : state.turn * evaluate(child) };
    }).sort((a, b) => b.order - a.order);
  }

  function visit(state, depth, quiet, alpha, beta, ply) {
    nodes++;
    guard();
    if (!depth && !quiet) {
      // Only the existence of a legal move matters at the final leaf.
      return engine.terminal(state, RULES) === null ? state.turn * evaluate(state) : -MATE + ply;
    }
    const candidates = legal(state);
    if (!candidates.length) return -MATE + ply;
    if (depth > 0) {
      return explore(state, candidates, depth - 1, quiet, alpha, beta, ply);
    }
    const staticScore = state.turn * evaluate(state);
    if (inCheck(state)) return explore(state, candidates, 0, quiet - 1, alpha, beta, ply);
    if (staticScore >= beta) return staticScore;
    const captures = candidates.filter(action => action.kind === 'move' && state.board[action.dst]);
    return explore(state, captures, 0, quiet - 1, Math.max(alpha, staticScore), beta, ply);
  }

  function explore(state, candidates, depth, quiet, alpha, beta, ply) {
    for (const { child } of rank(state, candidates)) {
      const value = -visit(child, depth, quiet, -beta, -alpha, ply + 1);
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return alpha;
  }

  let completed = fallback;
  function iteration(depth, quiet) {
    let best = -Infinity;
    let bestAction;
    for (const { action, child } of rank(root, actions, completed.depth ? completed.action : undefined)) {
      const value = -visit(child, depth - 1, quiet, -Infinity, -best, 1);
      if (value > best) {
        best = value;
        bestAction = action;
      }
    }
    return { action: bestAction, value: root.turn * best, depth };
  }

  try {
    completed = iteration(1, 0);
    for (let depth = quietDepth ? 1 : 2;
      depth <= maxDepth && Math.abs(completed.value) < MATE - completed.depth; depth++) {
      completed = iteration(depth, quietDepth);
    }
  } catch (error) {
    if (error !== TIME_LIMIT) throw error;
  }
  return { ...completed, nodes };
}

function recordPosition(history, state) {
  const key = engine.key(state);
  const seen = history.filter(entry => entry.key === key);
  history.push({ key, turn: state.turn, checked: inCheck(state), ply: state.ply });
  if (seen.length < 3) return null;
  const cycle = history.filter(entry => entry.ply > seen[0].ply);
  const checking = [1, -1].filter(side =>
    cycle.filter(entry => entry.turn === -side).every(entry => entry.checked));
  return checking.length === 1 ? { winner: -checking[0], reason: 'perpetual_check' }
    : { winner: 0, reason: 'repetition' };
}

module.exports = { initial, legal, advance, inCheck, hasLegal, usi, sfen, evaluator, search, recordPosition, pawnDropMate, MATE };
