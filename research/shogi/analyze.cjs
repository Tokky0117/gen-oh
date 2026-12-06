const assert = require('node:assert/strict');
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { advance, evaluator, fromSfen, label, usi, MATE } = require('./engine.cjs');
const { searchTactical } = require('./tactical.cjs');

function score(value) {
  return Math.abs(value) > MATE - 1000
    ? { type: 'mate', winner: value > 0 ? 'sente' : 'gote', plies: MATE - Math.abs(value) }
    : { type: 'cp', value: Math.round(value) };
}

function analyze(state, evaluate, { timeMs = 2000, lines = 3 } = {}) {
  const result = searchTactical(state, evaluate,
    { maxDepth: 12, quietDepth: 1, timeMs, lines, historyOrder: true });
  return {
    score_direction: 'sente_positive',
    terminal: result.action === null,
    depth: result.depth,
    nodes: result.nodes,
    candidates: (result.candidates ?? []).map(candidate => {
      let cursor = state;
      const pvLabels = candidate.pv.map(action => {
        const notation = label(cursor, action);
        cursor = advance(cursor, action);
        return notation;
      });
      return { move: usi(candidate.action), label: pvLabels[0], evaluation: score(candidate.value),
        pv: candidate.pv.map(usi), pv_labels: pvLabels };
    }),
  };
}

if (require.main === module) {
  const { values } = parseArgs({ options: {
    model: { type: 'string' }, sfen: { type: 'string' }, 'time-ms': { type: 'string', default: '2000' },
    lines: { type: 'string', default: '3' },
  } });
  const timeMs = Number(values['time-ms']);
  const lines = Number(values.lines);
  assert(values.model && values.sfen && Number.isSafeInteger(timeMs) && timeMs > 0
    && Number.isSafeInteger(lines) && lines > 0, 'Usage: analyze.cjs --model MODEL --sfen SFEN [--time-ms MS] [--lines N]');
  const evaluate = evaluator(JSON.parse(fs.readFileSync(values.model, 'utf8')), 'search');
  console.log(JSON.stringify(analyze(fromSfen(values.sfen), evaluate, { timeMs, lines }), null, 2));
}

module.exports = { analyze };
