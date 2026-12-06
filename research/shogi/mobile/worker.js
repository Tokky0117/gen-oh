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
const { evaluator, fromSfen, legal, search, usi } = engineModule.exports;
const evaluate = evaluator(model, 'search');
const states = positions.map(fromSfen);
const settings = { maxDepth: 12, quietDepth: 1 };

self.onmessage = ({ data }) => {
  const state = states[data.position];
  const start = performance.now();
  const result = search(state, evaluate, { ...settings, timeMs: data.budget });
  const engineMs = performance.now() - start;
  const move = usi(result.action);
  assert(legal(state).some(action => usi(action) === move), 'Illegal result');
  self.postMessage({ engineMs, depth: result.depth, move });
};
