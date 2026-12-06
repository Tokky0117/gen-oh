const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const game = read('index.html').match(/<script\b[^>]*\bid=["']engine["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
const serializer = read('research/pretrain/positions.cjs').match(/(const pieces = [\s\S]*?)\nfunction randomFor\(/)?.[1];
assert(game && serializer, 'Could not load the game rules and SFEN serializer');
const fixture = require('../budget-positions.json');
const model = read('research/pretrain/models/1m.json');
assert.equal(createHash('sha256').update(model).digest('hex'), fixture.model_sha256);
const worker = [
  "'use strict';",
  game,
  serializer,
  `function loadEngine(require, module) {\n${read('research/shogi/engine.cjs')}\n}`,
  `const model = ${model};`,
  `const positions = ${JSON.stringify(fixture.positions.slice(0, 12))};`,
  read('research/shogi/mobile/worker.js'),
].join('\n');
const html = read(process.argv.includes('--match') ? 'research/shogi/mobile/match.html'
  : 'research/shogi/mobile/template.html');
assert(html.includes('/*__WORKER_SOURCE__*/') && html.includes('/*__MODEL_SHA__*/'));
const destination = process.argv[2];
assert(destination, 'Usage: build.cjs OUTPUT.html');
fs.mkdirSync(path.dirname(destination), { recursive: true });
// Escape all opening tags inside the embedded worker literal to keep the outer script intact.
fs.writeFileSync(destination, html.replace('/*__MODEL_SHA__*/', JSON.stringify(fixture.model_sha256))
  .replace('/*__WORKER_SOURCE__*/', () => JSON.stringify(worker).replace(/</g, '\\u003c')));
