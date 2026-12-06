const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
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
 rep("if(s.mp[idx(s.turn)]>=r.cost)for(let i=0;i<81;i++)","if(!check(s.board,s.turn)&&s.mp[idx(s.turn)]>=r.cost)for(let i=0;i<81;i++)");
 rep('if(s.mp[idx(s.turn)]<r.cost)return [];','if(check(s.board,s.turn)||s.mp[idx(s.turn)]<r.cost)return [];');
 rep('if(check(n,s))return [];out.push(n);','if(check(n,s))continue;out.push(n);');
 rep('<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png">','');
 rep('CPU対戦プロトタイプ','Fairy-Stockfish 統合開発版（試験）');
 rep('<div class="player" id="enemy">','<section class="panel"><label>対戦形式 <select id="mode"><option value="normal">通常将棋</option><option value="genoh" selected>幻王（暫定ルール）</option></select></label><label>CPUの強さ <select id="depth"><option value="4">入門</option><option value="6">初級</option><option value="8" selected>中級</option><option value="10">上級</option><option value="12">最強（現構成）</option></select></label><p class="hint" id="strengthHint"></p><p class="hint">対戦形式の切り替えで新規対局。CPUの強さは次の手から変更できます。</p><a href="./NOTICES.html">オープンソースライセンス</a></section><div class="player" id="enemy">');
 rep('<label>CPU探索<select id="depth"><option value="1">1手・簡易</option><option value="2" selected>2手・標準</option></select></label>','');
 rep('CPU視点の評価値。通常手と魔法の期待値を比較します。','Fairy-Stockfishの評価は先手正。幻王のみMP込みのCPU視点近似評価を表示。');
 rep('通常の千日手・持将棋判定は未実装。簡易CPU搭載。','王手中の変身は禁止。通常将棋の持将棋判定は未実装。魔法確率改訂前の暫定版。');
 rep('</script>\n<script>\n\'use strict\';const E=Shogi','</script>\n<script src="./stockfish.js"></script><script src="./teacher-client.js"></script>\n<script>'+serializer+'\n'+strategy+'</script>\n<script>\n\'use strict\';const E=Shogi');
 rep('let rules={...E.DEFAULT},s=E.initial(rules)','let mode="genoh",strengths={normal:12,genoh:8},genohRules={...E.DEFAULT,depth:8},rules={...genohRules},s=E.initial(rules)');
 rep('function getActions(){acts=E.legal(s,rules);ended=acts.length?null:E.check(s.board,s.turn)?-s.turn:0;}','function getActions(){acts=E.legal(s,rules);ended=acts.length?null:mode==="normal"?-s.turn:E.check(s.board,s.turn)?-s.turn:0;if(mode==="normal"&&ended===null){const same=history.filter(n=>E.key(n)===E.key(s));if(same.length>=4){const cycle=history.filter(n=>n.ply>same[0].ply);const checkers=[1,-1].filter(side=>cycle.filter(n=>n.turn===-side).every(n=>E.check(n.board,n.turn)));ended=checkers.length===1?-checkers[0]:0;acts=[];}}}');
 rep('function render(){displayPlayer(\'enemy\',-1);displayPlayer(\'human\',1);','function render(){displayPlayer(\'enemy\',-1);displayPlayer(\'human\',1);document.querySelectorAll(".mp").forEach(el=>el.style.display=mode==="normal"?"none":"");$("magic").hidden=mode==="normal";$("magicHint").hidden=mode==="normal";$("depth").disabled=busy;updateStrengthHint();');
 rep('<main>','<section id="isolationProblem" hidden style="max-width:540px;margin:auto;padding:24px 14px"><h1>CPUの起動準備が必要です</h1><p id="isolationMessage" role="status"></p><p><a href="./index.html?repair=1" class="btn primary">起動環境を再確認</a></p><p class="hint">Safariで直接開いてください。ホーム画面からの起動で失敗する場合はSafariで確認してください。</p><p id="isolationDetails" class="hint"></p></section><main>');
 rep('引き分け（合法手なし）','引き分け');
 cut("$('decision').textContent=decision?",'function clickSquare(',"$('decision').textContent=showDecision(decision);}\n");
 rep('/*__GENOH_CPU_BRIDGE__*/',bridge);
 rep("function reset(){cancelCPU();s=E.initial(rules);","function reset(){cancelCPU();if($('promotion').open)$('promotion').close();s=E.initial(rules);");
 cut("$('apply').onclick=()=>{","$('export').onclick=", "$('mode').onchange=changeMode;$('depth').onchange=changeStrength;$('apply').onclick=applySettings;");
 rep("version:'0.2',rules,records,finalState:s","version:'fairy-integration-test',mode,rules,records,finalState:s");
 rep("reset();if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{});","prepareGame();");
 assert(!template.includes('Shogi.choose(')&&!template.includes('function choose(s,r=DEFAULT)'));
 return template;
}
module.exports={build,getInputs,cleanTemplate};
if(require.main===module){const [dir,out]=process.argv.slice(2);assert(dir&&out);const inputs={};for(const name of ['template','serializer','strategy','bridge'])inputs[name]=fs.readFileSync(path.join(dir,name+'.txt'),'utf8');fs.writeFileSync(out,build(inputs));}
