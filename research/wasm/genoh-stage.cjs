// Isolated integrated test package, never a Pages deployment.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const [pkg,source]=process.argv.slice(2);assert(pkg&&source);
const old=JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'stage-release.cjs'),pkg,source,'primary'],{encoding:'utf8'}));
const {root,dest}=old,sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const {build,getInputs}=require('./genoh-build.cjs');
try{
 const inputs=getInputs();fs.writeFileSync(path.join(dest,'arena.html'),build(inputs));
 const bootstrap=fs.readFileSync(path.join(__dirname,'release-bootstrap.html'),'utf8').replace('通常将棋 AI対戦研究','幻王 統合開発版').replace('教師AIのブラウザ環境','Fairy-Stockfishのブラウザ環境').replace('教師AIを準備できません','Fairy-Stockfishを準備できません').replace(' <a href="../shogi-arena.html">自作AIのみの対戦へ</a>','');
 fs.writeFileSync(path.join(dest,'index.html'),bootstrap);
 const notices=path.join(dest,'NOTICES.html');
 fs.writeFileSync(notices,fs.readFileSync(notices,'utf8').replace('外部AIについて（配布候補・未承認）','オープンソースライセンス（統合試験版）').replace('</h1>','</h1><p>NNUE無効。追加学習ネットワークなし。上流エンジンの改造なし。統合コードは別途GPL適用範囲の確認が必要。</p>'));
 const dir=path.join(root,'integrated-source-candidate');fs.mkdirSync(dir);
 for(const [k,v] of Object.entries(inputs))fs.writeFileSync(path.join(dir,k+'.txt'),v);
 for(const name of ['genoh-build.cjs','genoh-stage.cjs','teacher-client.js','primary-sw.js','release-bootstrap.html','stage-release.cjs'])fs.copyFileSync(path.join(__dirname,name),path.join(dir,name));
 const rebuilt=path.join(root,'rebuilt-integrated.html');
 execFileSync(process.execPath,[path.join(dir,'genoh-build.cjs'),dir,rebuilt]);assert.equal(sha(rebuilt),sha(path.join(dest,'arena.html')));
 fs.rmSync(rebuilt);
 const sw=fs.readFileSync(path.join(__dirname,'primary-sw.js'),'utf8'),h=createHash('sha256');
 for(const name of ['index.html','arena.html','stockfish.js','stockfish.wasm','stockfish.worker.js','teacher-client.js','NOTICES.html','AUTHORS','Copying.txt'])h.update(name+'\n'+sha(path.join(dest,name))+'\n');h.update(sw);
 fs.writeFileSync(path.join(dest,'sw.js'),sw.replace('__BUILD_ID__',h.digest('hex')));
 const manifest={...old,mode:'integrated',sourceCandidateRebuild:true};
 fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify(manifest));
}catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
