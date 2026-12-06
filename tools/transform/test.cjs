const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(process.argv[2]||'tools/transform/index.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.equal(scripts.length,2);scripts.forEach(s=>new vm.Script(s));
const ctx=vm.createContext({});vm.runInContext(scripts[0],ctx);
const result=expr=>JSON.parse(vm.runInContext('JSON.stringify('+expr+')',ctx));
const test=(s,reason=false)=>{const r=result('calculate('+s+')');assert.equal(Boolean(r.reason),reason);assert.ok(r.p.every(Number.isFinite));assert.ok(Math.abs(r.p.reduce((a,b)=>a+b,0)-(reason?0:1))<1e-10);return r};
assert.equal(test('init()').p[0],0);
assert.equal(test('({...init(),ng:[0,4]})').p[4],0);
assert.equal(test('({...init(),k:100,ng:[4]})').p[4],0);
assert.ok(test('({...init(),k:0,modifiers:neutralModifiers})').p.filter(x=>x>0).every(x=>Math.abs(x-1/6)<1e-10));
test('({...init(),ng:[1,2,3,4,5,6]})',true);
const actual=test('({...init(),target:6,k:2,modifiers:neutralModifiers,strengths:[10,30,30,50,50,100,100,550,550,550,550,1100,1300]})').p;
assert.ok(Math.abs(actual[5]-0.4176670316860801)<1e-10);
for(const [promoted,unpromoted] of [[7,0],[8,1],[9,2],[10,3],[11,5],[12,6]]){assert.deepEqual(test('({...init(),target:'+promoted+'})').p,test('({...init(),target:'+unpromoted+'})').p)}
const graphs=result('allProbabilities({...init(),ng:[0,4]})');assert.equal(graphs.length,7);for(const row of graphs){assert.equal(row.p[row.target],0);assert.equal(row.p[0],0);assert.equal(row.p[4],0);assert.ok(Math.abs(row.p.reduce((a,b)=>a+b,0)-1)<1e-10);assert.deepEqual(row.p,result('calculate({...init(),ng:[0,4],target:'+row.target+'})').p)}
assert.ok(!html.includes('id="inCheck"')&&!html.includes('id="checking"')&&!html.includes('id="promoted"'));assert.ok(html.includes('id="all-charts"')&&html.includes('class="piece-tabs"'));
const expectations=result('allProbabilities({...init(),k:0,modifiers:neutralModifiers})');for(const row of expectations){const strengths=[10,13,25,35,45,67,70];const expected=strengths.filter((_,i)=>i!==row.target).reduce((a,b)=>a+b,0)/6;assert.equal(row.before,strengths[row.target]);assert.ok(Math.abs(row.expected-expected)<1e-10);assert.ok(Math.abs(row.delta-(expected-row.before))<1e-10)}
const single=result('allProbabilities({...init(),ng:[0,1,2,3,4,5]})');assert.equal(single[6].expected,null);assert.equal(single[6].delta,null);assert.equal(single[0].expected,70);assert.equal(single[0].delta,60);
for(const row of graphs){assert.ok(Math.abs(row.expected-row.p.reduce((a,p,i)=>a+p*[10,13,25,35,45,67,70][i],0))<1e-10)}
assert.ok(html.includes('id="delta-charts"')&&html.includes('全対象駒の期待値'));
const rows=result('allProbabilities(init())');const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
close(rows[0].p[5]+rows[0].p[6],0.03644159009679891);close(rows[6].p[0],0.029310163851526936);close(rows[5].p[0],0.031899731316810245);close(rows[6].cross,0.5072029902882291);assert.ok(rows.every(r=>r.cross>=0.5-1e-10));close(rows[0].expected,23.3372474952342);close(rows[6].expected,50.93736027854096);
const before=result('allProbabilities({...init(),modifiers:neutralModifiers})');assert.ok(rows[6].p[5]<before[6].p[5]);close(rows[0].p[5],before[0].p[5]);const extreme=result('allProbabilities({...init(),k:100,strengths:[0,100000,100000,100000,100000,100000,100000],modifiers:[0.01,0.01,0.01,0.01]})');assert.ok(extreme.every(r=>r.p.every(Number.isFinite)&&Math.abs(r.p.reduce((a,b)=>a+b,0)-1)<1e-10));
assert.deepEqual(result('decodeSettings(snapshot()).modifiers'),[1,1,.9,.55]);assert.deepEqual(result('decodeSettings({...snapshot(),groupModifiers:undefined}).modifiers'),[1,1,1,1]);assert.throws(()=>result('decodeSettings({...snapshot(),groupModifiers:{"歩":0,"桂香":1,"金銀":1,"飛角":1}})'));
assert.ok(html.includes('id="cross-charts"')&&html.includes('id="extreme-metrics"')&&html.includes('id="modifiers"'));
console.log('PASS: proposal A probabilities, group correction, legacy settings, expectations, NG and promoted regression; scripts parsed');
