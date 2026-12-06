// Dry run only. Build exclusively in a new directory under os.tmpdir().
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {build}=require('../shogi/arena/build.cjs');
const record=require('../results/teacher-comparison-25.json');
const [packageDir,sourceArchive,mode]=process.argv.slice(2);
assert(mode===undefined||mode==='primary');
assert(packageDir&&sourceArchive,'Usage: stage-release.cjs PACKAGE SOURCE_ARCHIVE');
const commit=record.settings.wasmCommit;
const pkg=JSON.parse(fs.readFileSync(path.join(packageDir,'package.json'),'utf8'));
assert.equal(pkg.version,record.settings.wasmVersion);
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sourceList=execFileSync('tar',['-tzf',sourceArchive],{encoding:'utf8',maxBuffer:10*1024*1024}).trim().split('\n');
assert(sourceList.every(n=>n.startsWith('fairy-stockfish.wasm-'+commit+'/')||n==='fairy-stockfish.wasm-'+commit));
for(const required of ['src/Makefile','src/emscripten/Makefile','src/emscripten/README.md','src/emscripten/docker-compose.yml','Copying.txt','AUTHORS']){
 assert(sourceList.some(n=>n.endsWith('/'+required)),required+' missing');
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'gen-oh-teacher-dry-run-'));
const dest=path.join(root,'test','teacher-arena');fs.mkdirSync(dest,{recursive:true});
try{
 for(const [name,expected] of Object.entries(record.settings.packageFiles)){
  const file=path.join(packageDir,name);
  assert.equal(sha(file),expected.sha256,name);
  assert.equal(fs.statSync(file).size,expected.bytes,name);
  fs.copyFileSync(file,path.join(dest,name));
 }
 for(const [from,to] of [[mode==='primary'?'primary-sw.js':'isolation/sw.js','sw.js'],['release-bootstrap.html','index.html'],['teacher-client.js','teacher-client.js']])fs.copyFileSync(path.join(__dirname,from),path.join(dest,to));
 const sourceName='fairy-stockfish-source-'+commit+'.tar.gz';
 fs.copyFileSync(sourceArchive,path.join(dest,sourceName));
 const arena=mode==='primary'?require('./primary-build.cjs').buildPrimary():build(true,'wasm').replace('<h1>幻王 通常将棋 AI対戦研究</h1>','<h1>幻王 通常将棋 AI対戦研究</h1><p><a href="./NOTICES.html">外部AI・ソースコード・ライセンス</a></p>');
 fs.writeFileSync(path.join(dest,'arena.html'),arena);
 fs.writeFileSync(path.join(root,'test','shogi-arena.html'),build(false));
 fs.writeFileSync(path.join(dest,'NOTICES.html'),'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>外部AIの表示</title><h1>外部AIについて（配布候補・未承認）</h1><p>Fairy-Stockfish WASM 1.1.12 / '+commit+' / GPLv3</p><p><a href="./AUTHORS">著作者</a> / <a href="./Copying.txt">GPLv3全文</a> / <a href="./'+sourceName+'">固定コミットのソースアーカイブ</a></p><p>対応ソースとしての完全性と独自コードへの適用範囲は未確定。公開不可の研究用ビルド。</p><p><a href="https://github.com/fairy-stockfish/fairy-stockfish.wasm/tree/'+commit+'">上流ソース・ビルド手順</a></p><p><a href="./index.html">対戦に戻る</a></p></html>');
 // Candidate source bundle; not a license grant or distribution.
 if(mode==='primary'){
  const {getInputs}=require('./primary-build.cjs'),inputs=getInputs();
  const dir=path.join(root,'primary-source-candidate');fs.mkdirSync(dir);
  const files={'rules.js':inputs.game,'sfen.js':inputs.serializer,'primary-worker.js':inputs.worker,'arena-template.html':inputs.html};
  for(const [name,content] of Object.entries(files))fs.writeFileSync(path.join(dir,name),content);
  for(const name of ['primary-build.cjs','primary-sw.js','release-bootstrap.html','teacher-client.js'])fs.copyFileSync(path.join(__dirname,name),path.join(dir,name));
  fs.copyFileSync(path.join(dest,'NOTICES.html'),path.join(dir,'NOTICES.html'));
  fs.writeFileSync(path.join(dir,'package-provenance.json'),JSON.stringify(record.settings,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'README.txt'),'RESEARCH ONLY - NO DISTRIBUTION OR NEW LICENSE GRANT.\nThe extracted rules omit legacy search and evaluation. Rebuild arena.html with node primary-build.cjs . arena.html. Upstream source archive and the engine package provenance are separate. Source completeness and rights require approval before distribution.\n');
  const regenerated=path.join(root,'regenerated-arena.html');
  execFileSync(process.execPath,[path.join(dir,'primary-build.cjs'),dir,regenerated]);
  assert.equal(sha(regenerated),sha(path.join(dest,'arena.html')),'source candidate cannot reproduce arena');
  execFileSync('tar',['-czf',path.join(root,'primary-source-candidate.tar.gz'),'-C',root,'primary-source-candidate']);
  fs.rmSync(regenerated);
 }
 // Change the SW cache version whenever any precached file or SW template changes.
 if(mode==='primary'){
  const h=createHash('sha256');
  for(const name of ['index.html','arena.html','stockfish.js','stockfish.wasm','stockfish.worker.js','teacher-client.js','NOTICES.html','AUTHORS','Copying.txt','sw.js'])h.update(name+'\n'+sha(path.join(dest,name))+'\n');
  const file=path.join(dest,'sw.js');fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('__BUILD_ID__',h.digest('hex')));
 }
 const report={root,dest,mode:mode||'comparison',sourceName,sourceSha256:sha(sourceArchive),sourceBytes:fs.statSync(sourceArchive).size,sourceEntryCount:sourceList.length,packageVerified:true,sourceCandidateRebuild:mode==='primary'?true:null,publicReleaseApproved:false};
 fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
