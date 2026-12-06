const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const APP_VERSION='0.3.0';
function cleanTemplate(template){
 const a=template.indexOf('const VALUES=['),b=template.indexOf('function label(',a);
 assert(a>=0&&b>a,'legacy evaluation boundary');
 template=(template.slice(0,a)+template.slice(b)).replace('outcomes,evaluate,choose,label','outcomes,label');
 const c=template.indexOf('function cancelCPU(){'),d=template.indexOf('function reset(){',c);
 assert(c>=0&&d>c,'legacy CPU bridge boundary');
 return template.slice(0,c)+'/*__GENOH_CPU_BRIDGE__*/\n'+template.slice(d);
}
function getInputs(){
 return {template:cleanTemplate(read('index.html')),serializer:read('research/pretrain/positions.cjs').match(/(const pieces = [\s\S]*?)\nfunction randomFor\(/)?.[1],strategy:read('research/wasm/genoh-strategy.js'),bridge:read('research/wasm/genoh-bridge.js')};
}
function build({template,serializer,strategy,bridge}=getInputs()){
 assert(serializer&&strategy&&bridge);
 const rep=(a,b)=>{assert(template.includes(a),a);template=template.replace(a,()=>b);};
 const cut=(start,end,insert)=>{const a=template.indexOf(start),b=template.indexOf(end,a);assert(a>=0&&b>a,start);template=template.slice(0,a)+insert+template.slice(b);};
 // Only generated integrated test build changes. Preserve original rule and AI assets.
 // D12/D25/D26: generated integrated edition only.
 rep('const DEFAULT={max:6,recovery:2,initial:0,cost:4,mpValue:40,depth:2};','const DEFAULT={max:100,recovery:3,initial:0,cost:40,mpValue:4,depth:8};');
 rep('function magicBoards(b,s,d){const p=b[d],out=[];if(p*s>=0||abs(p)===K)return out;for(let t=1;t<=7;t++){if(t===BASE[abs(p)]||dead(t,row(d),-s)||t===P&&nifu(b,-s,col(d)))continue;const n=b.slice();n[d]=-s*t;if(check(n,s))return [];out.push(n);}return out;}',
 `const STRENGTH=[0,10,27,30,47,50,77,80],GROUP=[0,1,2,2,3,3,4,4],GROUP_MOD=[0,1,0.7,0.5,0.65];
function magicBoards(b,s,d){
 const p=b[d],out=[],owner=Math.sign(p),base=BASE[abs(p)];
 if(!p||abs(p)===K||check(b,s)||Array.from(targets(b,d)).includes(b.indexOf(-owner*K)))return out;
 for(let t=1;t<=7;t++){
  if(t===base||dead(t,row(d),owner)||(t===P&&nifu(b,owner,col(d))))continue;
  const n=b.slice();n[d]=owner*t;if(check(n,s))continue;out.push(n);
 }return out;
}
function distribution(s,a,r=DEFAULT){
 const ns=outcomes(s,a,r);if(!ns.length)return [];
 if(a.kind!=='magic')return [{state:ns[0],probability:1}];
 const t=BASE[abs(s.board[a.dst])];
 const weights=ns.map(n=>{const j=abs(n.board[a.dst]);return Math.exp(-5*Math.abs(STRENGTH[j]-STRENGTH[t])/100)*(GROUP[j]===GROUP[t]?GROUP_MOD[GROUP[t]]:1);});
 const total=weights.reduce((sum,w)=>sum+w,0);
 return ns.map((state,i)=>({state,probability:weights[i]/total}));
}
function sampleOutcome(branches,random=Math.random){
 if(!branches.length)return null;if(branches.length===1)return branches[0];
 const x=random();let sum=0;for(const branch of branches){sum+=branch.probability;if(x<sum)return branch;}return branches[branches.length-1];
}`);
 rep('if(s.mp[idx(s.turn)]>=r.cost)for(let i=0;i<81;i++)if(s.board[i]*s.turn<0&&abs(s.board[i])!==K&&magicBoards(s.board,s.turn,i).length)','if(!check(s.board,s.turn)&&s.mp[idx(s.turn)]>=r.cost)for(let i=0;i<81;i++)if(s.board[i]&&abs(s.board[i])!==K&&magicBoards(s.board,s.turn,i).length)');
 rep('if(s.mp[idx(s.turn)]<r.cost)return [];','if(check(s.board,s.turn)||s.mp[idx(s.turn)]<r.cost)return [];');
 rep('outcomes,label,key,magicBoards','outcomes,distribution,sampleOutcome,label,key,magicBoards');
 rep('const ns=E.outcomes(s,a,rules);if(!ns.length)return;const n=ns[Math.floor(Math.random()*ns.length)];','const branches=E.distribution(s,a,rules),chosen=E.sampleOutcome(branches);if(!chosen)return;const n=chosen.state;');
 rep('outcomeCount:ns.length,mpBefore','outcomeCount:branches.length,...(a.kind==="magic"?{transformProbability:chosen.probability,transformDistribution:branches.map(b=>({piece:E.NAMES[Math.abs(b.state.board[a.dst])],probability:b.probability}))}:{}),mpBefore');
 rep('max="12" value="6"','max="1000" value="100"');
 rep('id="max" type="number" min="1"','id="max" type="number" min="40"');
 rep('max="12" value="2"','max="1000" value="3"');
 rep('max="12" value="0"','max="1000" value="0"');
 rep('id="cost" type="number" min="1" max="12" value="4"','id="cost" type="number" value="40" readonly');
 rep('id="mpValue" type="number" min="0" max="1000" value="40"','id="mpValue" type="number" min="0" max="1000" value="4"');
 rep('変身する敵駒を選択','変身する駒を選択');
 rep('紫の枠の敵駒が対象。','紫の枠の味方・敵駒が対象。');
 rep('変身は1手消費。結果はランダムです。','変身は1手消費。駒ごとの確率で結果が決まります。');
 rep('変身は敵の王将以外を対象とし、合法な別種類の不成駒へ等確率で変更。','変身は味方・敵の玉以外を対象とし、D25の確率で合法な別種類の不成駒へ変更。');
 rep('Array.from({length:rules.max},(_,i)=>','Array.from({length:rules.max?10:0},(_,i)=>');
 rep("i<n?'on':''","(i+1)*rules.max/10<=n?'on':''");
 rep('<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png">','');
 rep('CPU対戦プロトタイプ','Fairy-Stockfish 統合開発版（試験）');
 rep('<span class="tag">v0.2.1</span>','<span class="tag" id="appVersion">v'+APP_VERSION+' TEST</span>');

 rep('<div class="player" id="enemy">','<section class="panel"><label>対戦形式 <select id="mode"><option value="normal">通常将棋</option><option value="genoh" selected>幻王・将棋重視</option><option value="genoh_magic">幻王・魔法重視</option></select></label><label>CPUの強さ <select id="depth"><option value="4">入門</option><option value="6">初級</option><option value="8" selected>中級</option><option value="10">上級</option><option value="12">最強（現構成）</option></select></label><p class="hint" id="strengthHint"></p><p class="hint">対戦形式の切り替えで新規対局。CPUの強さは次の手から変更できます。</p><a href="./NOTICES.html">オープンソースライセンス</a></section><div class="player" id="enemy">');
 rep('<a href="./NOTICES.html">オープンソースライセンス</a>','<a href="./NOTICES.html">オープンソースライセンス</a> <button class="btn" id="checkUpdate" type="button">最新版を確認</button><p class="hint">ビルド: <code id="appBuild">__APP_BUILD__</code></p>');
 rep('<label>CPU探索<select id="depth"><option value="1">1手・簡易</option><option value="2" selected>2手・標準</option></select></label>','');
 rep('CPU視点の評価値。通常手と魔法の期待値を比較します。','Fairy-Stockfishの評価は先手正。幻王のみMP込みのCPU視点近似評価を表示。');
 rep('通常の千日手・持将棋判定は未実装。簡易CPU搭載。','王手中の変身は禁止。通常将棋の持将棋判定は未実装。D25/D26統合版（MP・CPUバランスは暫定）。');
 rep('</script>\n<script>\n\'use strict\';const E=Shogi','</script>\n<script src="./stockfish.js"></script><script src="./teacher-client.js"></script>\n<script>'+serializer+'\n'+strategy+'</script>\n<script>\n\'use strict\';const E=Shogi');
 rep('let rules={...E.DEFAULT},s=E.initial(rules)','let mode="genoh",strengths={normal:12,genoh:8,genoh_magic:8},genohRules={genoh:{...E.DEFAULT},genoh_magic:{...E.DEFAULT,recovery:10}},rules={...genohRules.genoh},s=E.initial(rules)');
 rep('function getActions(){acts=E.legal(s,rules);ended=acts.length?null:E.check(s.board,s.turn)?-s.turn:0;}','function getActions(){acts=E.legal(s,rules);ended=acts.length?null:mode==="normal"?-s.turn:E.check(s.board,s.turn)?-s.turn:0;if(mode==="normal"&&ended===null){const same=history.filter(n=>E.key(n)===E.key(s));if(same.length>=4){const cycle=history.filter(n=>n.ply>same[0].ply);const checkers=[1,-1].filter(side=>cycle.filter(n=>n.turn===-side).every(n=>E.check(n.board,n.turn)));ended=checkers.length===1?-checkers[0]:0;acts=[];}}}');
 rep('function render(){displayPlayer(\'enemy\',-1);displayPlayer(\'human\',1);','function render(){displayPlayer(\'enemy\',-1);displayPlayer(\'human\',1);document.querySelectorAll(".mp").forEach(el=>el.style.display=mode==="normal"?"none":"");$("magic").hidden=mode==="normal";$("magicHint").hidden=mode==="normal";$("depth").disabled=busy;$("settings").hidden=mode==="normal";updateStrengthHint();');
 rep('<main>','<section id="isolationProblem" hidden style="max-width:540px;margin:auto;padding:24px 14px"><h1>CPUの起動準備が必要です</h1><p id="isolationMessage" role="status"></p><p><a href="./index.html?repair=1" class="btn primary">起動環境を再確認</a></p><p class="hint">Safariで直接開いてください。ホーム画面からの起動で失敗する場合はSafariで確認してください。</p><p id="isolationDetails" class="hint"></p></section><main>');
 rep('引き分け（合法手なし）','引き分け');
 cut("$('decision').textContent=decision?",'function clickSquare(',"$('decision').textContent=showDecision(decision);}\n");
 rep('/*__GENOH_CPU_BRIDGE__*/',bridge);
 rep("function reset(){cancelCPU();s=E.initial(rules);","function reset(){cancelCPU();if($('promotion').open)$('promotion').close();s=E.initial(rules);");
 cut("$('apply').onclick=()=>{","$('export').onclick=", "$('mode').onchange=changeMode;$('depth').onchange=changeStrength;$('apply').onclick=applySettings;$('checkUpdate').onclick=checkUpdate;");
 rep("version:'0.2',rules,records,finalState:s","version:'fairy-integration-d25-d26',appVersion:'"+APP_VERSION+"',appBuild:$('appBuild').textContent,mode,rules,records,finalState:s");
 rep("reset();if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{});","prepareGame();");
 assert(!template.includes('Shogi.choose(')&&!template.includes('function choose(s,r=DEFAULT)'));
 return template;
}
module.exports={build,getInputs,cleanTemplate,APP_VERSION};
if(require.main===module){const [dir,out]=process.argv.slice(2);assert(dir&&out);const inputs={};for(const name of ['template','serializer','strategy','bridge'])inputs[name]=fs.readFileSync(path.join(dir,name+'.txt'),'utf8');fs.writeFileSync(out,build(inputs));}
