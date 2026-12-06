const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');

const [input, output] = process.argv.slice(2);
assert(input && output, 'Usage: build.cjs REPORT OUTPUT.html');
const bytes = fs.readFileSync(input);
const report = JSON.parse(input.endsWith('.gz') ? gunzipSync(bytes) : bytes);
assert(report.games.length && report.games.every(game => game.positions.length));
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
assert(html.includes('__MATCH_REPORT__'));
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html.replace('__MATCH_REPORT__',
  () => JSON.stringify(report).replace(/</g, '\\u003c')));
