const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const { parseArgs } = require('node:util');
const { encode, judge } = require('../move-audit/audit.cjs');
const { evaluator, fromSfen, search, usi } = require('./engine.cjs');
const { Fairy } = require('./fairy.cjs');
const fixture = require('./budget-positions.json');

const TEACHER_SHA = '41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
const BUDGETS = [50, 200, 500];
const VARIANTS = [
  { name: 'baseline', incremental: false, cache: false },
  { name: 'incremental', incremental: true, cache: false },
  { name: 'cache', incremental: false, cache: true },
  { name: 'combined', incremental: true, cache: true },
];
const REFERENCE_DEPTH = 8;
const SEARCH = { maxDepth: 12, quietDepth: 1 };
const LARGE_LOSS_CP = 400;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const rounded = n => Number(n.toFixed(3));

function review(reference, forced, turn) {
  const loss = reference.type === 'cp' && forced.type === 'cp'
    ? turn * (reference.score - forced.score) : null;
  const losingMate = score => score.type === 'mate' && turn * score.score < 0;
  const winningMate = score => score.type === 'mate' && turn * score.score > 0;
  return {
    loss_cp: loss,
    large_loss: loss !== null && loss >= LARGE_LOSS_CP,
    new_mate_against: losingMate(forced) && !losingMate(reference),
    missed_mate: winningMate(reference) && !winningMate(forced),
  };
}

function summarize(rows) {
  const numeric = rows.filter(row => row.loss_cp !== null);
  const times = rows.map(row => row.elapsed_ms).sort((a, b) => a - b);
  const percentile = p => rounded(times[Math.ceil(p * rows.length) - 1]);
  const depthCounts = {};
  for (const row of rows) depthCounts[row.depth] = (depthCounts[row.depth] ?? 0) + 1;
  return {
    n: rows.length, numeric_pairs: numeric.length, large_losses: rows.filter(row => row.large_loss).length,
    new_mate_against: rows.filter(row => row.new_mate_against).length,
    missed_mate: rows.filter(row => row.missed_mate).length,
    depth_counts: depthCounts, cache_hits: rows.reduce((sum, row) => sum + row.cache_hits, 0),
    nodes: rows.reduce((sum, row) => sum + row.nodes, 0),
    median_ms: percentile(0.5), p95_ms: percentile(0.95),
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    fairy: { type: 'string' }, model: { type: 'string' }, output: { type: 'string' }, limit: { type: 'string' },
  } });
  for (const name of ['fairy', 'model', 'output']) assert(values[name], `Missing --${name}`);
  const limit = Number(values.limit ?? fixture.positions.length);
  assert(Number.isInteger(limit) && limit >= 1 && limit <= fixture.positions.length);
  assert.equal(sha256(fs.readFileSync(values.fairy)), TEACHER_SHA);
  const model = fs.readFileSync(values.model);
  assert.equal(sha256(model), fixture.model_sha256);
  const evaluate = evaluator(JSON.parse(model), 'search');
  const positions = fixture.positions.map(fromSfen);
  assert.equal(new Set(fixture.positions).size, positions.length);
  const conditions = VARIANTS.flatMap(variant => BUDGETS.map(timeMs => ({ variant, timeMs })));
  // Warm all search branches before the recorded runs.
  for (const state of positions.slice(0, 4)) for (const variant of VARIANTS) {
    search(state, evaluate, { ...SEARCH, ...variant, timeMs: 30 });
  }
  const fairy = new Fairy(fs.realpathSync(values.fairy));
  const rows = [];
  try {
    await fairy.setup();
    for (const [index, state] of positions.slice(0, limit).entries()) {
      const board = encode(state);
      const reference = await judge(fairy, board, REFERENCE_DEPTH);
      const forcedByMove = new Map([[reference.move, reference]]);
      // Rotate the order to distribute warm-up and CPU-load effects across conditions.
      for (let offset = 0; offset < conditions.length; offset++) {
        const { variant, timeMs } = conditions[(index + offset) % conditions.length];
        const start = performance.now();
        const decision = search(state, evaluate, { ...SEARCH, ...variant, timeMs });
        const elapsed = performance.now() - start;
        const move = usi(decision.action);
        assert(board.actions.has(move), board.sfen);
        if (!forcedByMove.has(move)) forcedByMove.set(move, await judge(fairy, board, REFERENCE_DEPTH, move));
        const forced = forcedByMove.get(move);
        rows.push({ position: index + 1, variant: variant.name, time_ms: timeMs, move,
          reference, forced, ...review(reference, forced, state.turn), elapsed_ms: elapsed,
          depth: decision.depth, nodes: decision.nodes, cache_hits: decision.cacheHits });
      }
      if ((index + 1) % 8 === 0 || index + 1 === limit) console.log(`Compared ${index + 1}/${limit} positions`);
    }
  } finally {
    fairy.close();
  }
  const results = Object.fromEntries(VARIANTS.map(variant => [variant.name,
    Object.fromEntries(BUDGETS.map(timeMs => [timeMs,
      summarize(rows.filter(row => row.variant === variant.name && row.time_ms === timeMs))]))]));
  const report = { model_sha256: fixture.model_sha256,
    teacher: { version: 'Fairy-Stockfish 14 LB classical', sha256: TEACHER_SHA, depth: REFERENCE_DEPTH },
    fixture_run: fixture.workflow_run, positions: limit, threshold_cp: LARGE_LOSS_CP,
    environment: { platform: process.platform, architecture: process.arch, cpu: os.cpus()[0]?.model, node: process.version },
    settings: SEARCH, results, rows };
  const temporary = values.output + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(report, null, 2) + '\n');
  fs.renameSync(temporary, values.output);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
