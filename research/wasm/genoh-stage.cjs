// Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only for the integrated edition.
// Stages into a temporary directory; never deploys on its own.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const [npmPkg,source,rebuiltPkg,flag]=process.argv.slice(2);assert(npmPkg&&source);
assert(flag===undefined||flag==='--approved');
const approved=flag==='--approved';
if(approved){
 const grant=require('./integrated-release-approval.json');
 assert(grant.approved&&grant.decision==='D23'&&grant.branch==='develop'&&grant.license==='GPL-3.0-only'&&!grant.mainApproved);
 assert(rebuiltPkg,'Approved release requires source-built engine');
}
const pkg=rebuiltPkg||npmPkg;
const old=JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'stage-release.cjs'),npmPkg,source,'primary'],{encoding:'utf8'}));
const {root,dest}=old,sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const {getInputs}=require('./genoh-build.cjs'),{buildPackage}=require('./genoh-package.cjs');
try{
 const inputs=getInputs(),dir=path.join(root,'integrated-source-candidate');fs.mkdirSync(dir);
 assert(!inputs.template.includes('function choose(s,r=DEFAULT)')&&!inputs.template.includes('Shogi.choose('),'Legacy CPU included in candidate template');
 const header='Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only; integration modified 2026-12-06; see Copying.txt.';
 for(const [k,v] of Object.entries(inputs))fs.writeFileSync(path.join(dir,k+'.txt'),approved?(k==='template'?v.replace('<!doctype html>','<!doctype html><!-- '+header+' -->'):'// '+header+'\n'+v):v);
 for(const name of ['genoh-build.cjs','genoh-package.cjs','teacher-client.js','primary-sw.js','genoh-launcher.cjs']){
  const v=fs.readFileSync(path.join(__dirname,name),'utf8');
  fs.writeFileSync(path.join(dir,name),(approved?'// '+header+'\n':'')+v);
 }
 let bootstrap=fs.readFileSync(path.join(__dirname,'release-bootstrap.html'),'utf8').replace('通常将棋 AI対戦研究','幻王 統合開発版').replace('教師AIのブラウザ環境','Fairy-Stockfishのブラウザ環境').replace('教師AIを準備できません','Fairy-Stockfishを準備できません').replace(' <a href="../shogi-arena.html">自作AIのみの対戦へ</a>','');
 const originalUpdate="  if(navigator.serviceWorker.controller?.scriptURL===expected&&!repair){location.replace(target.href);return;}\n  // Re-register only the scoped engine worker when the arena requests repair.\n  // Never unregister or clear origin-wide data; an offline active worker is still usable.\n  if(repair&&navigator.serviceWorker.controller?.scriptURL===expected){\n   try{const reg=await timeout(navigator.serviceWorker.getRegistration(scope.href));if(reg&&navigator.onLine)await timeout(reg.update());}catch(e){}\n   location.replace(target.href);return;\n  }";
 assert(bootstrap.includes(originalUpdate),'Integrated bootstrap update boundary');
 bootstrap=bootstrap.replace(originalUpdate,"  if(navigator.serviceWorker.controller?.scriptURL===expected){\n   // Check once on entry, but preserve offline launch and the active cache on network failure.\n   if(navigator.onLine)try{\n    const reg=await timeout(navigator.serviceWorker.getRegistration(scope.href));\n    if(reg){\n     await timeout(reg.update());\n     const worker=reg.installing||reg.waiting||reg.active;\n     if(worker&&navigator.serviceWorker.controller!==worker){\n      let notify;\n      try{await timeout(new Promise((resolve,reject)=>{\n       notify=()=>{if(worker.state==='redundant')reject(Error('Update failed'));else if(navigator.serviceWorker.controller===worker)resolve();};\n       navigator.serviceWorker.addEventListener('controllerchange',notify);worker.addEventListener('statechange',notify);notify();\n      }));}finally{if(notify){navigator.serviceWorker.removeEventListener('controllerchange',notify);worker.removeEventListener('statechange',notify);}}\n     }\n    }\n   }catch(e){/* Keep existing offline-capable version. */}\n   location.replace(target.href);return;\n  }");
 fs.writeFileSync(path.join(dir,'bootstrap.html'),approved?bootstrap.replace('<!doctype html>','<!doctype html><!-- '+header+' -->'):bootstrap);
 const sourceName=old.sourceName,sourceBundle=approved?'genoh-integrated-source.tar.gz':'genoh-integrated-source-candidate.tar.gz';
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
 if(rebuiltPkg)fs.writeFileSync(path.join(dir,'NOTICES.html'),notices.replace('上流エンジンの改造なし。','上流エンジンの改造なし。固定ソースを Emscripten 2.0.26 で再コンパイルした版（npm配布物とのビット同一性なし）。'));
 if(approved){
  fs.copyFileSync(path.join(dest,'Copying.txt'),path.join(dir,'Copying.txt'));
  fs.copyFileSync(path.join(__dirname,'INTEGRATED-LICENSE.txt'),path.join(dir,'INTEGRATED-LICENSE.txt'));
  const html='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>幻王 OSSライセンス</title><h1>幻王統合開発版・オープンソースライセンス</h1><p>Copyright (C) 2026 GEN-OH contributors. GPL-3.0-only. 統合変更日 2026-12-06。</p><p>GPLv3の条件に従い利用・改造・再配布できます。無保証です。</p><p>Fairy-Stockfish WASM 1.1.12 / '+settings.wasmCommit+' / GPLv3。上流著作権・著作者表示を維持。上流コードの変更なし。Emscripten 2.0.26 / SIMD有効 / NNUE無効・追加ネットワークなし。</p><p><a href="./AUTHORS">上流著作者</a> / <a href="./Copying.txt">GPLv3全文</a> / <a href="./INTEGRATED-LICENSE.txt">独自コードの適用範囲</a></p><h2>対応ソース（無償）</h2><p><a href="./'+sourceName+'">Fairy-Stockfish 固定ソース</a> / <a href="./'+sourceBundle+'">幻王統合版ソース・ビルド手順</a> / <a href="./package-provenance.json">ビルド情報</a> / <a href="./SHA256SUMS.txt">SHA-256</a></p><p><a href="https://github.com/fairy-stockfish/fairy-stockfish.wasm/tree/'+settings.wasmCommit+'">上流公式ソース</a></p><p><a href="./index.html">対戦へ戻る</a></p></html>';
  fs.writeFileSync(path.join(dir,'NOTICES.html'),html);
 }
 fs.writeFileSync(path.join(dir,'README.txt'),[
 approved?'GEN-OH integrated development edition. GPL-3.0-only; see INTEGRATED-LICENSE.txt and Copying.txt.':'RESEARCH CANDIDATE - NO NEW LICENSE GRANT OR PUBLIC DEPLOYMENT.',
 'GEN-OH integrated UI, rule and strategy source; legacy CPU evaluation/search removed from template.',
 'Upstream Fairy-Stockfish WASM 1.1.12, b2e693ef1e111233ce3fb40685921708b3276ed6, GPLv3; no upstream modifications; NNUE disabled.',
 rebuiltPkg?'Compile the engine: bash rebuild-upstream.sh /path/to/upstream.tar.gz /path/to/engine-output ./npm-package-files.json':'Get the pinned binary package: npm pack fairy-stockfish-nnue.wasm@1.1.12; extract it into package/.',
 'Get the matching upstream source archive from the adjacent NOTICES.html link (sha256 pinned in package-provenance.json).',
 'Upstream build instructions: src/emscripten/README.md in the upstream archive.',
 rebuiltPkg?'The candidate uses binaries from this source-build process; their exact hashes are in package-provenance.json. Independent repeat-build byte identity is not yet verified.':'Independent compilation succeeded, but npm binary byte identity was not achieved.',
 'Use Node.js 22: node genoh-package.cjs /path/to/package /path/to/upstream.tar.gz /path/to/empty-output',
 'The Node packaging step rebuilds the app and copies hash-checked engine binaries; the separate shell script performs C++/WASM compilation.',
 'Serve the output over HTTPS or localhost; the bootstrap installs a scoped service worker.',
 approved?'Owner approved D23, 2026-12-06. To build with newly compiled binaries that may differ bitwise, add --from-source to the node genoh-package.cjs command; the source hash and rebuild report are checked. The original launcher and SW source is genoh-launcher.cjs; run node genoh-launcher.cjs /path/to/test-directory to regenerate the parent launcher (requires the existing manifest and icons).':'Licensing scope and copyright permissions for GEN-OH code are pending owner approval.'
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
 const manifest={...old,publicReleaseApproved:approved,mode:'integrated',engineOrigin,sourceCandidateRebuild:true,sourceBundle,sourceBundleSha256:sha(archive),sourceBundleBytes:fs.statSync(archive).size,verifiedRebuiltFiles:Object.keys(files).length+1};
 fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify(manifest));
}catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
