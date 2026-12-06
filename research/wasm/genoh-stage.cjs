// Isolated integrated test package, never a Pages deployment.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const [npmPkg,source,rebuiltPkg]=process.argv.slice(2);assert(npmPkg&&source);
const pkg=rebuiltPkg||npmPkg;
const old=JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'stage-release.cjs'),npmPkg,source,'primary'],{encoding:'utf8'}));
const {root,dest}=old,sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const {getInputs}=require('./genoh-build.cjs'),{buildPackage}=require('./genoh-package.cjs');
try{
 const inputs=getInputs(),dir=path.join(root,'integrated-source-candidate');fs.mkdirSync(dir);
 assert(!inputs.template.includes('function choose(s,r=DEFAULT)')&&!inputs.template.includes('Shogi.choose('),'Legacy CPU included in candidate template');
 for(const [k,v] of Object.entries(inputs))fs.writeFileSync(path.join(dir,k+'.txt'),v);
 for(const name of ['genoh-build.cjs','genoh-package.cjs','teacher-client.js','primary-sw.js'])fs.copyFileSync(path.join(__dirname,name),path.join(dir,name));
 const bootstrap=fs.readFileSync(path.join(__dirname,'release-bootstrap.html'),'utf8').replace('通常将棋 AI対戦研究','幻王 統合開発版').replace('教師AIのブラウザ環境','Fairy-Stockfishのブラウザ環境').replace('教師AIを準備できません','Fairy-Stockfishを準備できません').replace(' <a href="../shogi-arena.html">自作AIのみの対戦へ</a>','');
 fs.writeFileSync(path.join(dir,'bootstrap.html'),bootstrap);
 const sourceName=old.sourceName,sourceBundle='genoh-integrated-source-candidate.tar.gz';
 const notices=fs.readFileSync(path.join(dest,'NOTICES.html'),'utf8').replace('外部AIについて（配布候補・未承認）','オープンソースライセンス（統合試験版）').replace('</h1>','</h1><p>NNUE無効。追加学習ネットワークなし。上流エンジンの改造なし。統合コードは別途GPL適用範囲の確認が必要。</p><p><a href="./'+sourceBundle+'">統合版ソース候補・再生成手順</a> / <a href="./SHA256SUMS.txt">配信物SHA-256</a></p>');
 fs.writeFileSync(path.join(dir,'NOTICES.html'),notices);
 fs.copyFileSync(path.join(dest,'Copying.txt'),path.join(dir,'UPSTREAM-Copying.txt'));
 fs.copyFileSync(path.join(dest,'AUTHORS'),path.join(dir,'UPSTREAM-AUTHORS'));
 const settings=require('../results/teacher-comparison-25.json').settings;
 const engineOrigin=rebuiltPkg?'source-rebuilt':'npm';
 let packageFiles=settings.packageFiles;
 if(rebuiltPkg){
  const report=JSON.parse(fs.readFileSync(path.join(pkg,'rebuild-report.json'),'utf8'));
  assert.equal(report.upstreamCommit,settings.wasmCommit);
  assert.equal(report.compiler,'emscripten/emsdk:2.0.26');assert.equal(report.embeddedNnue,false);assert.equal(report.simd,true);
  assert.equal(fs.readFileSync(path.join(pkg,'source-sha256.txt'),'utf8').trim().split(/\s+/)[0],sha(source));
  assert.deepEqual(Object.keys(report.files).sort(),Object.keys(settings.packageFiles).sort());
  packageFiles=Object.fromEntries(Object.entries(report.files).map(([name,value])=>[name,{sha256:value.sha256,bytes:value.bytes}]));
  for(const name of ['Copying.txt','AUTHORS'])assert.deepEqual(packageFiles[name],settings.packageFiles[name]);
  fs.copyFileSync(path.join(__dirname,'rebuild-upstream.sh'),path.join(dir,'rebuild-upstream.sh'));
  fs.writeFileSync(path.join(dir,'npm-package-files.json'),JSON.stringify(settings.packageFiles,null,2)+'\n');
  fs.copyFileSync(path.join(pkg,'rebuild-report.json'),path.join(dir,'rebuild-report.json'));
 }
 fs.writeFileSync(path.join(dir,'package-provenance.json'),JSON.stringify({...settings,packageFiles,engineOrigin,sourceName,sourceSha256:sha(source)},null,2)+'\n');
 if(rebuiltPkg)fs.writeFileSync(path.join(dir,'NOTICES.html'),notices.replace('上流エンジンの改造なし。','上流エンジンの改造なし。固定ソースを Emscripten 2.0.26 で再コンパイルした検証版（npm配布物とのビット同一性なし）。'));
 fs.writeFileSync(path.join(dir,'README.txt'),[
 'RESEARCH CANDIDATE - NO NEW LICENSE GRANT OR PUBLIC DEPLOYMENT.',
 'GEN-OH integrated UI, rule and strategy source; legacy CPU evaluation/search removed from template.',
 'Upstream Fairy-Stockfish WASM 1.1.12, b2e693ef1e111233ce3fb40685921708b3276ed6, GPLv3; no upstream modifications; NNUE disabled.',
 rebuiltPkg?'Compile the engine: bash rebuild-upstream.sh /path/to/upstream.tar.gz /path/to/engine-output ./npm-package-files.json':'Get the pinned binary package: npm pack fairy-stockfish-nnue.wasm@1.1.12; extract it into package/.',
 'Get the matching upstream source archive from the adjacent NOTICES.html link (sha256 pinned in package-provenance.json).',
 'Upstream build instructions: src/emscripten/README.md in the upstream archive.',
 rebuiltPkg?'The candidate uses binaries from this source-build process; their exact hashes are in package-provenance.json. Independent repeat-build byte identity is not yet verified.':'Independent compilation succeeded, but npm binary byte identity was not achieved.',
 'Use Node.js 22: node genoh-package.cjs /path/to/package /path/to/upstream.tar.gz /path/to/empty-output',
 'The Node packaging step rebuilds the app and copies hash-checked engine binaries; the separate shell script performs C++/WASM compilation.',
 'Serve the output over HTTPS or localhost; the bootstrap installs a scoped service worker.',
 'Licensing scope and copyright permissions for GEN-OH code are pending owner approval.'
 ].join('\n')+'\n');
 fs.rmSync(dest,{recursive:true,force:true});fs.mkdirSync(dest,{recursive:true});
 const files=buildPackage(dir,pkg,source,dest);
 const archive=path.join(dest,sourceBundle);
 execFileSync('tar',['-czf',archive,'-C',root,'integrated-source-candidate']);
 const unpack=path.join(root,'unpacked');fs.mkdirSync(unpack);
 execFileSync('tar',['-xzf',archive,'-C',unpack]);
 const rebuild=path.join(root,'rebuilt-integrated');
 const result=JSON.parse(execFileSync(process.execPath,[path.join(unpack,'integrated-source-candidate','genoh-package.cjs'),pkg,source,rebuild],{encoding:'utf8'}));
 assert.deepEqual(result,files);
 for(const name of [...Object.keys(files),'SHA256SUMS.txt'])assert.equal(sha(path.join(rebuild,name)),sha(path.join(dest,name)),name);
 const manifest={...old,mode:'integrated',engineOrigin,sourceCandidateRebuild:true,sourceBundle,sourceBundleSha256:sha(archive),sourceBundleBytes:fs.statSync(archive).size,verifiedRebuiltFiles:Object.keys(files).length+1};
 fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify(manifest));
}catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
