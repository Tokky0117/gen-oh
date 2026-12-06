const { performance } = require('node:perf_hooks');
const { advance, hasLegal, inCheck, legal, MATE } = require('./engine.cjs');

const TIME_LIMIT = Symbol('search deadline');
const MAX_CACHE = 32768;
const id = action => action.kind === 'move' ? (action.src * 81 + action.dst) * 2 + Number(action.promote)
  : 81 * 81 * 2 + action.piece * 81 + action.dst;

function searchTactical(root, evaluate, { maxDepth, timeMs = Infinity, quietDepth }) {
  const deadline = performance.now() + timeMs;
  const table = new Map();
  const rootValue = evaluate(root);
  let nodes = 0;

  function guard() {
    if (performance.now() >= deadline) throw TIME_LIMIT;
  }

  function rank(state, candidates, staticValue, preferred) {
    return candidates.map(action => {
      guard();
      const child = advance(state, action);
      const value = evaluate.after ? evaluate.after(state, action, child, staticValue) : evaluate(child);
      return { action, child, value, priority: id(action) === preferred ? Infinity : state.turn * value };
    }).sort((a, b) => b.priority - a.priority);
  }

  function quiet(state, value, depth, checkBudget, alpha, beta, ply) {
    const checked = inCheck(state);
    const staticScore = state.turn * value;
    if ((!depth && (!checked || !checkBudget)) || (!checked && staticScore >= beta)) {
      return hasLegal(state) ? staticScore : -MATE + ply;
    }
    const all = legal(state);
    if (!all.length) return -MATE + ply;
    const moves = checked ? all : all.filter(action =>
      action.kind === 'move' && (state.board[action.dst] || action.promote));
    let best = checked ? -Infinity : staticScore;
    for (const { child, value: childValue } of rank(state, moves, value)) {
      alpha = Math.max(alpha, best);
      best = Math.max(best, -visit(child, childValue, 0, Math.max(0, depth - 1),
        checkBudget - Number(checked && !depth), -beta, -alpha, ply + 1));
      if (best >= beta) break;
    }
    return best;
  }

  function visit(state, value, depth, quietLeft, checkBudget, alpha, beta, ply) {
    nodes++;
    guard();
    if (depth === 0) {
      return quiet(state, value, quietLeft, checkBudget, alpha, beta, ply);
    }
    // Include ply so cached mate distances stay relative to this root.
    const key = `${ply}|${state.turn}|${state.board.join(',')}|${state.hands.map(hand => hand.join(',')).join('|')}`;
    const cached = table.get(key);
    if (cached?.depth >= depth && (cached.bound === 'exact'
      || (cached.bound === 'lower' && cached.score >= beta)
      || (cached.bound === 'upper' && cached.score <= alpha))) return cached.score;
    const candidates = legal(state);
    if (!candidates.length) return -MATE + ply;
    const originalAlpha = alpha;
    let best = -Infinity;
    let bestMove;
    for (const { action, child, value: childValue } of rank(state, candidates, value, cached?.move)) {
      const score = -visit(child, childValue, depth - 1, quietLeft, checkBudget, -beta, -alpha, ply + 1);
      if (score > best) {
        best = score;
        bestMove = id(action);
      }
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    if ((cached?.depth ?? -1) <= depth && (cached || table.size < MAX_CACHE)) {
      const bound = best >= beta ? 'lower' : best <= originalAlpha ? 'upper' : 'exact';
      table.set(key, { depth, score: best, move: bestMove, bound });
    }
    return best;
  }

  const candidates = legal(root);
  if (!candidates.length) return { action: null, value: -MATE * root.turn, depth: 0, nodes };
  let completed = { action: candidates[0], value: rootValue, depth: 0 };
  function iteration(depth, quietLeft) {
    const preferred = completed.depth ? id(completed.action) : undefined;
    let best = -Infinity;
    let action;
    for (const candidate of rank(root, candidates, rootValue, preferred)) {
      const score = -visit(candidate.child, candidate.value, depth - 1, quietLeft,
        quietLeft ? 1 : 0, -Infinity, -best, 1);
      if (score > best) {
        best = score;
        action = candidate.action;
      }
    }
    return { action, value: root.turn * best, depth };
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

module.exports = { searchTactical };
