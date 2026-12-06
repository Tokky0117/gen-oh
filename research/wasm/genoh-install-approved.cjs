// Copyright (C) 2026 GEN-OH contributors; GPL-3.0-only
// Install only the exact browser-tested approved files; no main path writes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const [mf,rf,pub]=process.argv.slice(2);
const m=JSON.parse(fs.readFileSync(mf,'utf8')),r=JSON.parse(fs.readFileSync(rf,'utf8'));
assert(m.publicReleaseApproved&&m.pagesDryRun&&m.engineOrigin==='source-rebuilt');
for(const b of ['chromium','webkit'])assert(r[b]?.pass&&r[b]?.migration?.oldCacheRemoved&&r[b]?.normalRegression?.restart&&r[b]?.genohRegression?.restart&&r[b]?.sourceArchivesVerified&&r[b]?.engineOrigin==='source-rebuilt');
const from=path.join(m.root,'gen-oh'),dst=path.resolve(pub),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
for(const n of ['index.html','sw.js','tools/transform/index.html','test/manifest.webmanifest','test/icon-192.png','test/icon-512.png'])assert.equal(sha(path.join(from,n)),sha(path.join(dst,n)),n);
const child=path.join(from,'test','teacher-arena');
for(const line of fs.readFileSync(path.join(child,'SHA256SUMS.txt'),'utf8').trim().split('\n')){const [h,n]=line.split('  ');assert.equal(sha(path.join(child,n)),h,n);}
assert.equal(sha(path.join(child,m.sourceBundle)),m.sourceBundleSha256);
assert.equal(sha(path.join(child,m.sourceName)),m.sourceSha256);
const target=path.join(dst,'test','teacher-arena');assert(!fs.existsSync(target));
fs.cpSync(child,target,{recursive:true,errorOnExist:true,force:false});
for(const n of ['index.html','sw.js','legacy.html'])fs.copyFileSync(path.join(from,'test',n),path.join(dst,'test',n));
for(const n of fs.readdirSync(child))assert.equal(sha(path.join(child,n)),sha(path.join(target,n)),n);
console.log('Approved integrated edition installed from the exact tested stage; root and tool unchanged.');
