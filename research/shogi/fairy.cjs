const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

class Fairy {
  constructor(executable) {
    this.process = spawn(executable, { stdio: ['pipe', 'pipe', 'inherit'] });
    this.lines = createInterface({ input: this.process.stdout });
    this.lines.on('line', line => this.pending?.onLine(line));
    this.process.on('error', error => this.pending?.finish(error));
    this.process.stdin.on('error', error => this.pending?.finish(error));
    this.process.on('exit', code => this.pending?.finish(new Error(`Fairy-Stockfish exited (${code})`)));
  }

  request(commands, marker) {
    assert(!this.pending, 'Concurrent engine commands');
    return new Promise((resolve, reject) => {
      const lines = [];
      const finish = error => {
        clearTimeout(timer);
        this.pending = null;
        if (error) reject(error);
        else resolve(lines);
      };
      const timer = setTimeout(() => finish(new Error(`No ${marker}: ${lines.slice(-6).join('\n')}`)), 30000);
      this.pending = {
        finish,
        onLine: line => {
          lines.push(line);
          if (line.startsWith(marker)) finish();
        },
      };
      this.process.stdin.write(commands.join('\n') + '\n');
    });
  }

  async setup() {
    const lines = await this.request(['usi'], 'usiok');
    assert(lines.includes('id name Fairy-Stockfish 14 LB'));
    await this.request(['setoption name UCI_Variant value shogi', 'setoption name Use NNUE value false',
      'setoption name Threads value 1', 'setoption name Hash value 1', 'isready'], 'readyok');
  }

  async reset() {
    await this.request(['usinewgame', 'isready'], 'readyok');
  }

  async legal(position) {
    const lines = await this.request([position, 'go perft 1'], 'Nodes searched:');
    return lines.flatMap(line => line.match(/^(\S+): 1$/)?.[1] ?? []).sort();
  }

  async evaluate(position) {
    const lines = await this.request([position, 'eval', 'isready'], 'readyok');
    const output = lines.find(line => line.trim().startsWith('Final evaluation'));
    if (output?.includes('none (in check)')) return null;
    const score = output?.match(/Final evaluation\s+([+-]?\d+(?:\.\d+)?)\s+\(white side\)/);
    assert(score, `Missing static evaluation: ${output}`);
    return Math.round(100 * Number(score[1]));
  }

  async search(position, limit, turn) {
    const lines = await this.request([position, `go ${limit}`], 'bestmove ');
    const scores = lines.flatMap(line => {
      const match = line.match(/^info depth (\d+)\b.*?\bscore (cp|mate) ([+-]?\d+)\b(?! (?:lowerbound|upperbound))/);
      return match ? [{ depth: Number(match[1]), type: match[2], score: turn * Number(match[3]) }] : [];
    });
    return { move: lines.at(-1).split(' ')[1], ...scores.at(-1) };
  }

  async candidates(position, depth, turn, moves, count = 3) {
    count = Math.min(count, moves.length);
    if (!count) return { depth: 0, candidates: [] };
    await this.reset();
    await this.request([`setoption name MultiPV value ${count}`, 'isready'], 'readyok');
    try {
      const lines = await this.request([position, `go depth ${depth} searchmoves ${moves.join(' ')}`], 'bestmove ');
      const byDepth = new Map();
      for (const line of lines) {
        const match = line.match(/^info depth (\d+).*?\bmultipv (\d+) score (cp|mate) ([+-]?\d+) (?!lowerbound|upperbound).*?\bpv (.+)$/);
        if (!match) continue;
        const [, level, rank, type, raw, pvText] = match;
        const score = turn * Number(raw);
        const pv = pvText.trim().split(/\s+/);
        const group = byDepth.get(Number(level)) ?? new Map();
        group.set(Number(rank), { move: pv[0], pv,
          evaluation: type === 'cp' ? { type, value: score }
            : { type, winner: score > 0 ? 'sente' : 'gote', moves: Math.abs(score) } });
        byDepth.set(Number(level), group);
      }
      const selected = Array.from(byDepth.keys()).sort((a, b) => b - a)
        .find(level => byDepth.get(level).size === count);
      assert(selected, `No complete MultiPV at ${position}: ${lines.slice(-6).join('\n')}`);
      const entries = byDepth.get(selected);
      return { depth: selected, candidates: Array.from({ length: count }, (_, i) => entries.get(i + 1)) };
    } finally {
      await this.request(['setoption name MultiPV value 1', 'isready'], 'readyok');
    }
  }

  close() {
    this.process.kill();
    this.lines.close();
  }
}

module.exports = { Fairy };
