// Reconstruct app and copy exact upstream binary package. Local research only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function buildPackage(dir,pkg,source,dest){
 const {build}=require(path.resolve(dir,'genoh-build.cjs'));
 const inputs=Object.fromEntries(['template','serializer','strategy','bridge'].map(k=>[k,fs.readFileSync(path.join(dir,k+'.txt'),'utf8')]));
 const p=JSON.parse(fs.readFileSync(path.join(dir,'package-provenance.json'),'utf8'));
 assert.equal(JSON.parse(fs.readFileSync(path.join(pkg,'package.json'),'utf8')).version,p.wasmVersion);
 assert.equal(sha(source),p.sourceSha256,'Unexpected upstream source archive');
 fs.mkdirSync(dest,{recursive:true});assert.equal(fs.readdirSync(dest).length,0,'Destination must be empty');
 for(const [name,expected] of Object.entries(p.packageFiles)){
  const file=path.join(pkg,name);
  assert.equal(sha(file),expected.sha256,name);assert.equal(fs.statSync(file).size,expected.bytes,name);
  fs.copyFileSync(file,path.join(dest,name));
 }
 for(const name of ['teacher-client.js','NOTICES.html'])fs.copyFileSync(path.join(dir,name),path.join(dest,name));
 fs.writeFileSync(path.join(dest,'arena.html'),build(inputs));
 fs.copyFileSync(path.join(dir,'bootstrap.html'),path.join(dest,'index.html'));
 fs.copyFileSync(source,path.join(dest,p.sourceName));
 const sw=fs.readFileSync(path.join(dir,'primary-sw.js'),'utf8'),h=createHash('sha256');
 for(const name of ['index.html','arena.html','stockfish.js','stockfish.wasm','stockfish.worker.js','teacher-client.js','NOTICES.html','AUTHORS','Copying.txt'])h.update(name+'\n'+sha(path.join(dest,name))+'\n');
 h.update(sw);fs.writeFileSync(path.join(dest,'sw.js'),sw.replace('__BUILD_ID__',h.digest('hex')));
 const files=Object.fromEntries(fs.readdirSync(dest).sort().map(name=>[name,sha(path.join(dest,name))]));
 fs.writeFileSync(path.join(dest,'SHA256SUMS.txt'),Object.entries(files).map(([name,hash])=>hash+'  '+name).join('\n')+'\n');
 return files;
}
module.exports={buildPackage};
if(require.main===module){const [pkg,source,dest]=process.argv.slice(2);assert(pkg&&source&&dest,'Usage: node genoh-package.cjs PACKAGE_DIR UPSTREAM_SOURCE_TAR DEST');console.log(JSON.stringify(buildPackage(__dirname,pkg,source,dest)));}
