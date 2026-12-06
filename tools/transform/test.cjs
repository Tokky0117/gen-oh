const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(process.argv[2]||'tools/transform/index.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.equal(scripts.length,2);scripts.forEach(s=>new vm.Script(s));
const ctx=vm.createContext({});vm.runInContext(scripts[0],ctx);
const result=expr=>JSON.parse(vm.runInContext('JSON.stringify('+expr+')',ctx));
const test=(s,reason=false)=>{const r=result('calculate('+s+')');assert.equal(Boolean(r.reason),reason);assert.ok(r.p.every(Number.isFinite));assert.ok(Math.abs(r.p.reduce((a,b)=>a+b,0)-(reason?0:1))<1e-10);return r};
assert.equal(test('init()').p[3],0);
assert.equal(test('({...init(),ng:[0,4]})').p[4],0);
assert.equal(test('({...init(),k:100,ng:[4]})').p[4],0);
assert.ok(test('({...init(),k:0})').p.filter(x=>x>0).every(x=>Math.abs(x-1/6)<1e-10));
test('({...init(),ng:[0,1,2,4,5,6]})',true);
const actual=test('({...init(),target:6,k:2,strengths:[10,30,30,50,50,100,100,550,550,550,550,1100,1300]})').p;
assert.ok(Math.abs(actual[5]-0.4176670316860801)<1e-10);
for(const [promoted,unpromoted] of [[7,0],[8,1],[9,2],[10,3],[11,5],[12,6]]){assert.deepEqual(test('({...init(),target:'+promoted+'})').p,test('({...init(),target:'+unpromoted+'})').p)}
const graphs=result('allProbabilities({...init(),ng:[0,4]})');assert.equal(graphs.length,7);for(const row of graphs){assert.equal(row.p[row.target],0);assert.equal(row.p[0],0);assert.equal(row.p[4],0);assert.ok(Math.abs(row.p.reduce((a,b)=>a+b,0)-1)<1e-10);assert.deepEqual(row.p,result('calculate({...init(),ng:[0,4],target:'+row.target+'})').p)}
assert.ok(!html.includes('id="inCheck"')&&!html.includes('id="checking"')&&!html.includes('id="promoted"'));assert.ok(html.includes('id="all-charts"')&&html.includes('class="piece-tabs"'));
console.log('PASS: probability regression, six promoted equivalences, seven all-target charts, simplified controls; both scripts parsed');
