const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const { createInterface } = require('node:readline');
const { parseArgs } = require('node:util');
const { Fairy } = require('./fairy.cjs');
const { searchTactical } = require('./tactical.cjs');
const { initial, legal, advance, inCheck, usi, sfen, evaluator, search, recordPosition, pawnDropMate, MATE } = require('./engine.cjs');

const TEACHER_SHA = '41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
const SEED = 20261206;
const readJson = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const position = state => 'position sfen ' + sfen(state);
const key = notation => notation.split(' ').slice(0, 3).join(' ');
const rounded = number => Number(number.toFixed(3));
const endMoves = new Set(['(none)', '0000', 'resign', 'win']);

function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function samples(count, startingPly, plyRange, random) {
  const result = new Map();
  while (result.size < count) {
    let state = initial();
    const moves = [];
    const target = startingPly + Math.floor(random() * plyRange);
    for (let ply = 0; ply < target; ply++) {
      const candidates = legal(state);
      if (!candidates.length) break;
      const captures = candidates.filter(action => action.kind === 'move' && state.board[action.dst]);
      const pool = captures.length && random() < 0.4 ? captures : candidates;
      const action = pool[Math.floor(random() * pool.length)];
      moves.push(usi(action));
      state = advance(state, action);
    }
    if (moves.length === target && legal(state).length) result.set(key(sfen(state)), { state, moves });
  }
  return [...result.values()];
}

async function holdout(candidates, trainingFile, expectedCount, count) {
  const byKey = new Map();
  candidates.forEach(({ state }, index) => {
    const canonical = state.turn > 0 ? state : { ...state, turn: 1,
      board: state.board.slice().reverse().map(piece => -piece), hands: state.hands.slice().reverse() };
    const notation = key(sfen(canonical));
    const indexes = byKey.get(notation) ?? [];
    indexes.push(index);
    byKey.set(notation, indexes);
  });
  const excluded = new Set();
  let rows = 0;
  const hash = createHash('sha256');
  const input = fs.createReadStream(trainingFile);
  input.on('data', chunk => hash.update(chunk));
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    const row = JSON.parse(line);
    assert.equal(row.id, ++rows, 'Expected the original ordered position dataset');
    const [board, turn, hands] = row.sfen.split(' ');
    let notation = key(row.sfen);
    if (turn === 'w') {
      // Reverse SFEN squares, preserving the promotion prefix and reversing piece colors.
      const swapped = piece => piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase();
      const mirroredBoard = board.match(/\+?[a-z]|[1-9/]/gi).reverse().map(swapped).join('');
      const handParts = hands === '-' ? [] : hands.match(/\d*[a-z]/gi);
      const mirroredHands = [...handParts.filter(part => part === part.toLowerCase()),
        ...handParts.filter(part => part !== part.toLowerCase())].map(swapped).join('') || '-';
      notation = `${mirroredBoard} b ${mirroredHands}`;
    }
    for (const index of byKey.get(notation) ?? []) excluded.add(index);
  }
  assert.equal(rows, expectedCount, 'Dataset must match the model training report');
  const selected = candidates.filter((_, index) => !excluded.has(index)).slice(0, count);
  assert.equal(selected.length, count, 'Too few held-out positions');
  return { selected, excluded: excluded.size, datasetHash: hash.digest('hex') };
}

async function timed(fn) {
  const start = performance.now();
  const value = await fn();
  return { value, ms: performance.now() - start };
}

function latency(values) {
  if (!values.length) return { n: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = p => rounded(sorted[Math.ceil(p * sorted.length) - 1]);
  return { n: sorted.length, median_ms: percentile(0.5), p95_ms: percentile(0.95) };
}

function errors(pairs) {
  const n = pairs.length;
  if (!n) return { n };
  return { n,
    mae_cp: rounded(pairs.reduce((sum, [a, b]) => sum + Math.abs(a - b), 0) / n),
    rmse_cp: rounded(Math.sqrt(pairs.reduce((sum, [a, b]) => sum + (a - b) ** 2, 0) / n)) };
}

async function compareLegal(fairy, notation, state, ownMoves) {
  const teacherMoves = await fairy.legal(notation);
  const extra = teacherMoves.filter(move => !ownMoves.has(move));
  assert(extra.every(move => pawnDropMate(state, move)), `Unexpected extra Fairy-Stockfish moves ${extra} at ${sfen(state)}`);
  assert.deepEqual(teacherMoves.filter(move => ownMoves.has(move)), [...ownMoves].sort(), sfen(state));
  return extra;
}

function restriction(illegal, ownMoves) {
  return illegal.length ? ' searchmoves ' + [...ownMoves].join(' ') : '';
}

async function compareEvaluations(fairy, evaluate, fixtures, settings, choose) {
  const results = [];
  const fixed = new Map();
  for (const { state } of fixtures) {
    const notation = position(state);
    const moves = new Set(legal(state).map(usi));
    const illegal = await compareLegal(fairy, notation, state, moves);
    const restrict = restriction(illegal, moves);
    const reference = await fairy.search(notation, `depth ${settings.referenceDepth}${restrict}`, state.turn);
    if (reference.type === 'cp') assert.equal(reference.depth, settings.referenceDepth);
    else assert.equal(reference.type, 'mate');
    fixed.set(state, { reference, restrict, illegal });
    await fairy.reset();
  }
  // Warm both evaluators and both search paths before timing the fixed sample.
  for (const { state } of fixtures.slice(0, 4)) {
    evaluate(state);
    await fairy.evaluate(position(state));
    choose(state, evaluate, settings);
    await fairy.search(position(state), `movetime ${settings.timeMs}`, state.turn);
  }
  for (const { state } of fixtures) {
    const notation = position(state);
    await fairy.reset();
    const customStatic = await timed(() => evaluate(state));
    const fairyStatic = await timed(() => fairy.evaluate(notation));
    const custom = await timed(() => choose(state, evaluate, settings));
    const { reference, restrict, illegal } = fixed.get(state);
    const teacher = await timed(() => fairy.search(notation, `movetime ${settings.timeMs}${restrict}`, state.turn));
    assert(custom.value.action && !endMoves.has(teacher.value.move), notation);
    results.push({ sfen: sfen(state), reference, excluded_pawn_drops: illegal, custom_static: customStatic.value,
      fairy_static: fairyStatic.value, custom_search: custom.value.value, custom_depth: custom.value.depth,
      fairy_search: teacher.value, ms: { custom_static: customStatic.ms, fairy_static: fairyStatic.ms,
        custom_search: custom.ms, fairy_search: teacher.ms } });
  }
  const numeric = results.filter(row => row.reference.type === 'cp');
  const staticPairs = numeric.filter(row => row.fairy_static !== null);
  const searchPairs = numeric.filter(row => Math.abs(row.custom_search) < MATE - 100
    && row.fairy_search.type === 'cp' && row.custom_depth > 0);
  const compare = (rows, get) => errors(rows.map(row => [get(row), row.reference.score]));
  return { n: results.length, reference_mates: results.length - numeric.length,
    pawn_drop_mates_excluded: results.reduce((sum, row) => sum + row.excluded_pawn_drops.length, 0),
    fairy_static_missing: results.filter(row => row.fairy_static === null).length,
    search_pair_excluded: numeric.length - searchPairs.length,
    versus_reference: {
      custom_static: compare(staticPairs, row => row.custom_static),
      fairy_static: compare(staticPairs, row => row.fairy_static),
      custom_search: compare(searchPairs, row => row.custom_search),
      fairy_search: compare(searchPairs, row => row.fairy_search.score),
    },
    latency: Object.fromEntries(Object.keys(results[0].ms).map(name => [name,
      latency(results.filter(row => name !== 'fairy_static' || row.fairy_static !== null)
        .filter(row => name !== 'custom_static' || row.fairy_static !== null).map(row => row.ms[name]))])),
    positions: results };
}

async function play(fairy, evaluate, opening, side, settings, choose, opponent) {
  await fairy.reset();
  const moves = [...opening.moves];
  const decisions = [];
  let state = initial();
  const history = [];
  const excludedPawnDrops = [];
  recordPosition(history, state);
  for (const move of moves) {
    state = advance(state, legal(state).find(action => usi(action) === move));
    assert.equal(recordPosition(history, state), null);
  }
  assert.equal(sfen(state), sfen(opening.state));
  let result;
  for (;;) {
    const byMove = new Map(legal(state).map(action => [usi(action), action]));
    if (!byMove.size) {
      result = { winner: -state.turn, reason: inCheck(state) ? 'mate' : 'no_legal_move' };
      break;
    }
    if (decisions.length >= settings.maxPlies) {
      result = { winner: null, reason: 'ply_cap' };
      break;
    }
    const notation = 'position startpos moves ' + moves.join(' ');
    const movesForTeacher = new Set(byMove.keys());
    const illegal = await compareLegal(fairy, notation, state, movesForTeacher);
    if (illegal.length) excludedPawnDrops.push({ sfen: sfen(state), moves: illegal });
    const own = side === state.turn;
    const localSearch = own ? choose : opponent;
    const decision = localSearch ? await timed(() => localSearch(state, evaluate, settings))
      : await timed(() => fairy.search(notation, `movetime ${settings.fairyTimeMs ?? settings.timeMs}${restriction(illegal, movesForTeacher)}`, state.turn));
    const move = localSearch ? usi(decision.value.action) : decision.value.move;
    if (move === 'resign') {
      result = { winner: -state.turn, reason: 'resignation' };
      break;
    }
    const action = byMove.get(move);
    assert(action, `Unexpected move ${move} at ${sfen(state)}`);
    decisions.push({ ms: decision.ms, depth: decision.value.depth, custom: own });
    moves.push(move);
    state = advance(state, action);
    result = recordPosition(history, state);
    if (result) break;
  }
  const summarize = own => {
    const subset = decisions.filter(item => item.custom === own);
    return { ...latency(subset.map(item => item.ms)),
      depth_counts: Object.fromEntries([...new Set(subset.map(item => item.depth))].map(depth =>
        [depth ?? 'unknown', subset.filter(item => item.depth === depth).length])) };
  };
  return { custom_side: side === 1 ? 'sente' : 'gote', opening: opening.moves,
    moves, ...result, score: result.winner === null ? null : result.winner === 0 ? 0.5 : Number(result.winner === side),
    custom: summarize(true), [opponent ? 'baseline' : 'fairy']: summarize(false),
    excluded_pawn_drops: excludedPawnDrops, final_sfen: sfen(state) };
}

function matches(games) {
  const n = games.length;
  const counts = { win: 0, draw: 0, loss: 0, unresolved: 0 };
  for (const { score } of games) {
    counts[score === null ? 'unresolved' : score === 1 ? 'win' : score === 0 ? 'loss' : 'draw']++;
  }
  const points = counts.win + 0.5 * counts.draw;
  const pairedScores = [];
  for (let i = 0; i < n; i += 2) {
    if (games[i].score !== null && games[i + 1].score !== null) {
      pairedScores.push((games[i].score + games[i + 1].score) * 0.5);
    }
  }
  // Treat the two colors from one opening as one observation in [0, 1].
  const radius = Math.sqrt(Math.log(2 / 0.05) / (2 * (n / 2)));
  return { n, ...counts, complete_opening_pairs: pairedScores.length,
    pawn_drop_mates_excluded: games.reduce((sum, game) => sum +
      game.excluded_pawn_drops.reduce((count, row) => count + row.moves.length, 0), 0),
    win_rate: counts.unresolved ? null : rounded(counts.win / n),
    score_rate: counts.unresolved ? null : rounded(points / n),
    score_rate_bounds: [rounded(points / n), rounded((points + counts.unresolved) / n)],
    paired_hoeffding_95: [rounded(Math.max(0, points / n - radius)),
      rounded(Math.min(1, (points + counts.unresolved) / n + radius))], games };
}

async function main() {
  const { values } = parseArgs({ options: {
    fairy: { type: 'string' }, model: { type: 'string' }, dataset: { type: 'string' },
    'training-report': { type: 'string' }, output: { type: 'string' },
    'time-ms': { type: 'string', default: '50' }, 'eval-count': { type: 'string', default: '64' },
    'openings': { type: 'string', default: '12' }, 'max-plies': { type: 'string', default: '256' },
    'reference-depth': { type: 'string', default: '8' }, 'max-depth': { type: 'string', default: '12' },
    'quiet-depth': { type: 'string', default: '1' }, label: { type: 'string', default: 'search' },
    search: { type: 'string', default: 'baseline' }, 'matches-only': { type: 'boolean', default: false },
    'against-baseline': { type: 'boolean', default: false },
    'fairy-time-ms': { type: 'string' },
    startpos: { type: 'boolean', default: false },
  } });
  const required = ['fairy', 'model', 'training-report', 'output'];
  if (!values['matches-only']) required.push('dataset');
  for (const name of required) {
    assert(values[name], `Missing --${name}`);
  }
  const settings = {};
  for (const name of ['time-ms', 'eval-count', 'openings', 'max-plies', 'reference-depth', 'max-depth', 'quiet-depth']) {
    const number = Number(values[name]);
    assert(Number.isSafeInteger(number) && number >= (name === 'quiet-depth' ? 0 : 1), `Invalid --${name}`);
    settings[name.replace(/-(.)/g, (_, letter) => letter.toUpperCase())] = number;
  }
  assert(['search', 'static'].includes(values.label));
  assert(['baseline', 'tactical'].includes(values.search));
  const choose = values.search === 'tactical' ? searchTactical : search;
  const opponent = values['against-baseline']
    ? (state, evaluate, settings) => search(state, evaluate, { ...settings, quietDepth: 1 })
    : null;
  assert(!opponent || (values['matches-only'] && values.search === 'tactical'),
    '--against-baseline requires --matches-only --search tactical');
  if (values['fairy-time-ms'] !== undefined) {
    assert(values['matches-only'] && !opponent, '--fairy-time-ms requires a match against Fairy-Stockfish');
    const time = Number(values['fairy-time-ms']);
    assert(Number.isSafeInteger(time) && time > 0, 'Invalid --fairy-time-ms');
    settings.fairyTimeMs = time;
  }
  assert.equal(digest(fs.readFileSync(values.fairy)), TEACHER_SHA);
  const model = readJson(values.model);
  const training = readJson(values['training-report']);
  assert.equal(model.training_positions, training.counts.train_paired);
  const fixtures = values['matches-only'] ? null
    : await holdout(samples(settings.evalCount * 2, 12, 107, rng(SEED)), values.dataset, training.positions, settings.evalCount);
  if (values.startpos) settings.openings = 1;
  const openings = values.startpos ? [{ state: initial(), moves: [] }]
    : samples(settings.openings, 6, 7, rng(SEED + 1));
  const evaluate = evaluator(model, values.label);
  const fairy = new Fairy(fs.realpathSync(values.fairy));
  try {
    await fairy.setup();
    let evaluation;
    if (fixtures) {
      evaluation = await compareEvaluations(fairy, evaluate, fixtures.selected, settings, choose);
      console.log(`Compared ${evaluation.n} held-out positions`);
    } else {
      for (const { state } of samples(4, 12, 40, rng(SEED + 2))) {
        choose(state, evaluate, settings);
        if (opponent) opponent(state, evaluate, settings);
        else await fairy.search(position(state), `movetime ${settings.fairyTimeMs ?? settings.timeMs}`, state.turn);
      }
    }
    const games = [];
    for (const opening of openings) {
      for (const side of [1, -1]) {
        const game = await play(fairy, evaluate, opening, side, settings, choose, opponent);
        games.push(game);
        console.log(`Game ${games.length}/${2 * openings.length}: ${game.custom_side}, ${game.reason}, score=${game.score}`);
      }
    }
    const report = { settings, search: values.search, opponent: opponent ? 'baseline' : 'fairy', seed: SEED, environment: { platform: process.platform,
      architecture: process.arch, cpu: os.cpus()[0]?.model, node: process.version },
    teacher: { version: 'Fairy-Stockfish 14 LB', nnue: false, threads: 1, hash_mib: 1, sha256: TEACHER_SHA },
    model: { label: values.label, sha256: digest(fs.readFileSync(values.model)),
      dataset_positions: training.positions, training_positions: model.training_positions,
      dataset_sha256: fixtures?.datasetHash },
    holdout_overlap_excluded: fixtures?.excluded, evaluation, match: matches(games) };
    const temporary = values.output + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(report, null, 2) + '\n');
    fs.renameSync(temporary, values.output);
  } finally {
    fairy.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
