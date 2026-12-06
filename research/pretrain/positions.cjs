// Generate nested samples using the prototype's legal moves and chance outcomes.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { compileFunction } = require('node:vm');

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

function generate(count, output) {
  const seen = new Set();
  const rules = engine.DEFAULT;
  const temporary = output + '.tmp';
  const fd = fs.openSync(temporary, 'w');
  let written = 0;
  let buffer = '';
  let game = 0;
  try {
    while (written < count) {
      game++;
      const random = randomFor(game);
      const pick = xs => xs[Math.floor(random() * xs.length)];
      const validation = game % 5 === 0;
      let state = engine.initial(rules);
      for (let step = 0; step < 96 && written < count; step++) {
        const legal = engine.legal(state, rules);
        if (!legal.length) break;
        if (step >= 8 && (step - 8) % 3 === 0) {
          const notation = sfen(state);
          // Collapse repeats and color/rotation equivalents before splitting.
          const mirror = { ...state, board: state.board.slice().reverse().map(p => -p),
            hands: [state.hands[1], state.hands[0]], turn: -state.turn };
          const canonical = state.turn === 1 ? notation : sfen(mirror);
          const key = createHash('sha256').update(canonical.slice(0, canonical.lastIndexOf(' ')))
            .digest('base64').slice(0, 22);
          if (!seen.has(key)) {
            seen.add(key);
            buffer += JSON.stringify({ id: ++written, game, validation, sfen: notation,
              mp: state.mp, inCheck: engine.check(state.board, state.turn) }) + '\n';
            if (written % 512 === 0) {
              fs.writeSync(fd, buffer);
              buffer = '';
            }
          }
        }
        const magic = legal.filter(a => a.kind === 'magic');
        const captures = legal.filter(a => a.kind === 'move' && state.board[a.dst]);
        const normal = legal.filter(a => a.kind !== 'magic');
        const pool = magic.length && random() < 0.22 ? magic
          : captures.length && random() < 0.4 ? captures : normal.length ? normal : legal;
        state = pick(engine.outcomes(state, pick(pool), rules));
      }
    }
    fs.writeSync(fd, buffer);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporary, output);
  console.log(`${written} unique positions from ${game} games`);
}

if (require.main === module) {
  const count = Number(process.argv[2]);
  assert(Number.isSafeInteger(count) && count > 0 && process.argv[3], 'usage: positions.cjs COUNT OUTPUT');
  generate(count, process.argv[3]);
}
module.exports = { engine, sfen };
