const assert = (truth, message) => {
  if (!truth) throw new Error(message || 'Validation failed');
};
assert.equal = (actual, expected) => assert(actual === expected);
assert.deepEqual = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));
const dependencies = {
  'node:assert/strict': assert,
  'node:perf_hooks': { performance },
  '../pretrain/positions.cjs': { engine: self.Shogi, sfen },
};
// Load the same search module as the Node benchmark with its browser equivalents.
const engineModule = { exports: {} };
loadEngine(name => dependencies[name], engineModule);
const { advance, evaluator, fromSfen, initial, legal, recordPosition, search, usi } = engineModule.exports;
const evaluate = evaluator(model, 'search');
const states = positions.map(fromSfen);
const settings = { maxDepth: 12, quietDepth: 1 };

function decide(state, budget) {
  const start = performance.now();
  const result = search(state, evaluate, { ...settings, timeMs: budget });
  const engineMs = performance.now() - start;
  assert(result.action && legal(state).some(action => usi(action) === usi(result.action)), 'Illegal result');
  return { ...result, engineMs };
}

let match;
let history;
let end;
function sendMatch(type, detail = {}) {
  const actions = end ? [] : legal(match);
  if (!end && actions.length === 0) end = { winner: -match.turn };
  self.postMessage({ type, state: match, actions, end, ...detail });
}

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'start') {
      match = initial();
      history = [];
      end = recordPosition(history, match);
      sendMatch('ready');
    } else if (data.type === 'turn') {
      assert(match?.turn === 1 && !end, 'Invalid turn');
      const action = legal(match).find(a => usi(a) === data.move);
      assert(action, 'Illegal move');
      match = advance(match, action);
      end = recordPosition(history, match);
      sendMatch('human');
      if (end) return;
      const cpu = decide(match, 200);
      match = advance(match, cpu.action);
      end = recordPosition(history, match);
      sendMatch('cpu', { engineMs: cpu.engineMs, depth: cpu.depth, move: usi(cpu.action) });
    } else {
      const result = decide(states[data.position], data.budget);
      self.postMessage({ engineMs: result.engineMs, depth: result.depth, move: usi(result.action) });
    }
  } catch (error) {
    if (!data.type) throw error;
    self.postMessage({ type: 'error', message: error.message });
  }
};
