// Generate nested samples using the prototype's legal moves and chance outcomes.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { compileFunction } = require('node:vm');
const { isMainThread, parentPort, Worker } = require('node:worker_threads');

const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
const source = html.match(/<script\b[^>]*\bid=["']engine["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
assert(source, 'embedded engine not found');
const context = {};
compileFunction(source, ['globalThis'])(context);
const engine = context.Shogi;
const pieces = ['', 'P', 'L', 'N', 'S', 'G', 'B', 'R', 'K',
  '+P', '+L', '+N', '+S', '+B', '+R'];

function sfen(s) {
  const rows = [];
  for (let rank = 0; rank < 9; rank++) {
    const row = s.board.slice(9 * rank, 9 * (rank + 1));
    rows.push(row.map(p => p > 0 ? pieces[p] : p < 0 ? pieces[-p].toLowerCase() : '0')
      .join('').replace(/0+/g, run => String(run.length)));
  }
  let hands = '';
  for (const [side, counts] of s.hands.entries()) {
    for (let p = 7; p >= 1; p--) {
      const n = counts[p - 1];
      if (n) hands += (n > 1 ? n : '') + (side ? pieces[p].toLowerCase() : pieces[p]);
    }
  }
  return `${rows.join('/')} ${s.turn === 1 ? 'b' : 'w'} ${hands || '-'} ${s.ply + 1}`;
}

function randomFor(game) {
  let seed = Math.imul(game, 1777) + 12345;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function play(game) {
  const random = randomFor(game);
  const pick = xs => xs[Math.floor(random() * xs.length)];
  const rules = engine.DEFAULT;
  const records = [];
  let state = engine.initial(rules);
  for (let step = 0; step < 96; step++) {
    const legal = engine.legal(state, rules);
    if (!legal.length) break;
    if (step >= 8 && (step - 8) % 3 === 0) {
      const notation = sfen(state);
      // Canonicalize the board, hands and side to move before deduplication.
      const mirror = { ...state, board: state.board.slice().reverse().map(p => -p),
        hands: [state.hands[1], state.hands[0]], turn: -state.turn };
      const canonical = state.turn === 1 ? notation : sfen(mirror);
      const key = createHash('sha256').update(canonical.slice(0, canonical.lastIndexOf(' ')))
        .digest('base64').slice(0, 22);
      records.push({ key, notation, mp: state.mp, inCheck: engine.check(state.board, state.turn) });
    }
    const magic = legal.filter(a => a.kind === 'magic');
    const captures = legal.filter(a => a.kind === 'move' && state.board[a.dst]);
    const normal = legal.filter(a => a.kind !== 'magic');
    const pool = magic.length && random() < 0.22 ? magic
      : captures.length && random() < 0.4 ? captures : normal.length ? normal : legal;
    state = pick(engine.outcomes(state, pick(pool), rules));
  }
  return [game, records];
}

function playBatch(first) {
  return Array.from({ length: 8 }, (_, index) => play(first + index));
}

function ask(worker, game) {
  return new Promise((resolve, reject) => {
    function onMessage(result) {
      worker.off('error', onError);
      worker.off('exit', onExit);
      resolve(result);
    }
    function onError(error) {
      worker.off('message', onMessage);
      worker.off('exit', onExit);
      reject(error);
    }
    function onExit(code) {
      onError(new Error(`Position worker exited with status ${code}`));
    }
    worker.once('message', onMessage);
    worker.once('error', onError);
    worker.once('exit', onExit);
    worker.postMessage(game);
  });
}

async function generate(count, output, parallelism) {
  const seen = new Set();
  const temporary = output + '.tmp';
  const fd = fs.openSync(temporary, 'w');
  const workers = parallelism === 1 ? [] : Array.from({ length: parallelism }, () => new Worker(__filename));
  let written = 0;
  let buffer = '';
  let game = 0;
  try {
    for (let first = 1; written < count; first += 8 * parallelism) {
      const batches = workers.length
        ? await Promise.all(workers.map((worker, index) => ask(worker, first + 8 * index)))
        : [playBatch(first)];
      for (const [number, records] of batches.flat()) {
        if (written >= count) break;
        game = number;
        for (const { key, notation, mp, inCheck } of records) {
          if (seen.has(key)) continue;
          seen.add(key);
          buffer += JSON.stringify({ id: ++written, game, validation: game % 5 === 0,
            sfen: notation, mp, inCheck }) + '\n';
          if (written % 512 === 0) {
            fs.writeSync(fd, buffer);
            buffer = '';
          }
          if (written === count) break;
        }
      }
    }
    fs.writeSync(fd, buffer);
  } finally {
    fs.closeSync(fd);
    await Promise.all(workers.map(worker => worker.terminate()));
  }
  fs.renameSync(temporary, output);
  console.log(`${written} unique positions from ${game} games`);
}

if (!isMainThread) {
  parentPort.on('message', first => parentPort.postMessage(playBatch(first)));
} else if (require.main === module) {
  const count = Number(process.argv[2]);
  const workers = Number(process.argv[4] || 1);
  assert(Number.isSafeInteger(count) && count > 0 && process.argv[3] &&
    Number.isSafeInteger(workers) && workers > 0, 'usage: positions.cjs COUNT OUTPUT [WORKERS]');
  generate(count, process.argv[3], workers).catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = { engine, sfen };
