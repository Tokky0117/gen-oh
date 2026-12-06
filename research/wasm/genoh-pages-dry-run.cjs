// Temporary Pages layout simulation only. No deployment or license grant.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const [manifestPath,stable,preview,tools]=process.argv.slice(2);
const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
assert(typeof m.publicReleaseApproved==='boolean');assert.equal(m.engineOrigin,'source-rebuilt');
const root=path.resolve(m.root),dest=path.resolve(m.dest),pub=path.join(root,'gen-oh');
assert.equal(dest,path.join(root,'test','teacher-arena'));
assert(!fs.existsSync(pub));
execFileSync('python3',[path.join(stable,'scripts/build_pages.py'),stable,preview,pub]);
const tool=path.join(pub,'tools','transform');fs.mkdirSync(tool,{recursive:true});
fs.copyFileSync(path.join(tools,'tools','transform','index.html'),path.join(tool,'index.html'));
const test=path.join(pub,'test');
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const protectedFiles=['index.html','sw.js','tools/transform/index.html'].map(n=>[n,hash(path.join(pub,n))]);
// Preserve a pre-upgrade snapshot for migration tests, including its active SW.
fs.cpSync(pub,path.join(root,'legacy-pages','gen-oh'),{recursive:true});
fs.cpSync(dest,path.join(test,'teacher-arena'),{recursive:true,errorOnExist:true,force:false});
fs.copyFileSync(path.join(test,'index.html'),path.join(test,'legacy.html'));
// Cache the entry launcher itself so the existing installed PWA start_url works offline.
// The parent worker handles ONLY the launcher, never the child engine or unrelated tools.
const cache=require('./genoh-launcher.cjs').installLauncher(test,m.publicReleaseApproved);
m.launcherCache=cache;
for(const [n,h] of protectedFiles)assert.equal(hash(path.join(pub,n)),h,n);
for(const n of fs.readdirSync(dest))assert.equal(hash(path.join(dest,n)),hash(path.join(test,'teacher-arena',n)),n);
m.pagesDryRun=true;fs.writeFileSync(manifestPath,JSON.stringify(m,null,2)+'\n');
console.log('Pages layout simulated; protected paths unchanged; no deployment.');
