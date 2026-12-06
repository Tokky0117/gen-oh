#!/usr/bin/env bash
# Rebuild the engine from the exact source archive offered by the candidate.
# Research only: never copy these binaries to Pages.
set -euo pipefail
archive=$(realpath "${1:?source archive required}")
out=$(realpath -m "${2:?output directory required}")
expected=$(realpath "${3:-$(dirname "$0")/../results/teacher-comparison-25.json}")
commit=b2e693ef1e111233ce3fb40685921708b3276ed6
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
tar -xzf "$archive" -C "$work"
src="$work/fairy-stockfish.wasm-$commit"
test -f "$src/src/emscripten/Makefile"
# Published npm engine identifies itself with an empty upstream field.
# The archive has no .git; provide the same build metadata explicitly.
docker run --rm -v "$src:/app" -w /app/src/emscripten emscripten/emsdk:2.0.26 \
  make -C .. emscripten_build ARCH=wasm embedded_nnue=no wasm_simd=yes \
  EM_COMMIT=b2e693ef EM_UPSTREAM= EM_EMSCRIPTEN=2.0.26
mkdir -p "$out"
for name in stockfish.js stockfish.wasm stockfish.worker.js AUTHORS Copying.txt; do
  cp "$src/src/emscripten/public/$name" "$out/$name"
done
cp "$src/src/emscripten/public/package.json" "$out/package.json"
sha256sum "$archive" > "$out/source-sha256.txt"
node - "$out" "$expected" <<'NODE'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=process.argv[2],reference=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),expected=reference.settings?.packageFiles||reference;
const files=Object.fromEntries(Object.entries(expected).map(([name,e])=>{
 const bytes=fs.readFileSync(path.join(dir,name)),sha256=crypto.createHash('sha256').update(bytes).digest('hex');
 return [name,{sha256,bytes:bytes.length,expectedSha256:e.sha256,expectedBytes:e.bytes,identical:sha256===e.sha256&&bytes.length===e.bytes}];
}));
const report={upstreamCommit:'b2e693ef1e111233ce3fb40685921708b3276ed6',compiler:'emscripten/emsdk:2.0.26',embeddedNnue:false,simd:true,allIdentical:Object.values(files).every(f=>f.identical),files};
fs.writeFileSync(path.join(dir,'rebuild-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
NODE
