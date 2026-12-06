# 通常将棋の対戦ベンチマーク

幻王の合法手生成を魔法・MPなしで使い、学習済み評価器と全幅の反復深化・αβ探索を組み合わせる。探索の末端では取り合いと王手への応手を追加で読む。時間切れでは完了済みの最深探索の手を返す。先後の入れ替え、千日手、連続王手の反則を対戦ランナーが処理する。持将棋・入玉宣言は対象外。256手で未決着なら未決着として集計する。

各対局手番で両エンジンの合法手集合を照合する。Fairy-Stockfish 14 の一手列挙に現れる打ち歩詰めを検出した場合、実際の着手候補を通常将棋の合法手に制限する。ほかの不一致があれば計測を中断する。

```sh
node research/shogi/benchmark.cjs \
  --fairy "$work/fairy-stockfish" \
  --model research/pretrain/models/100k.json \
  --dataset "$work/positions-100000.jsonl" \
  --training-report research/results/pretrain-100k.json \
  --output "$work/shogi-100k.json"
```

局面データ、教師の取得、依存条件は [事前学習手順](../pretrain/README.md) を参照。標準条件は探索教師モデル、評価64局面、12開始局面を先後交代して24局、1手あたり双方50ms、参照は Fairy-Stockfish 14 LB classical の深さ8。固定seedで通常将棋の局面を生成し、学習用データと同じ局面および先後反転局面を照合・除外する。

評価精度は両者とも数値を取得できるペアのMAE・RMSEを報告する。詰み・探索未完了などで比較対象外となった件数も残す。処理速度はウォームアップ後の中央値・95パーセンタイル。Fairy-Stockfish 側は常駐プロセスへのUSI往復を含む。勝率と得点率は未決着がない場合に算出し、未決着がある場合は得点率の取りうる範囲を示す。信頼区間は先後一組の得点率を一つの観測として計算する。開始局面は固定seedの擬似対局に基づくため、結果はこの条件での比較値。

100万局面は [GitHub Actions](https://github.com/Tokky0117/gen-oh/actions/workflows/shogi-benchmark.yml) が学習データを再生成し、検証済みモデルで測定する。集計は `research/results/shogi-1m.json` に保存し、局面別の評価と全棋譜は実行結果に添付する。

## 探索方式の比較

`--search tactical` は、駒の移動に伴う評価値の差分計算、同一局面の探索結果の再利用、取り・成り・王手への応手の追加探索を試す研究用設定。追加探索の手数は `--quiet-depth` で指定し、その末端で王手がかかっていれば応手をさらに1手読む。通常は `baseline` を使う。対戦だけを再比較する場合は `--matches-only` を指定する。Fairy-Stockfish を共通の相手にして、同じ開始局面から先後を交代する。

```sh
bench() {
  node research/shogi/benchmark.cjs --fairy "$work/fairy-stockfish" \
    --model research/pretrain/models/1m.json \
    --training-report research/results/pretrain-1m.json --matches-only "$@"
}
bench --output "$work/search-baseline.json"
bench --search tactical --quiet-depth 1 --output "$work/search-tactical-1.json"
bench --search tactical --quiet-depth 2 --output "$work/search-tactical-2.json"
bench --search tactical --quiet-depth 2 --against-baseline --openings 4 --max-plies 128 \
  --output "$work/search-head-to-head.json"
```

対Fairy-Stockfishの棋譜は [着手評価ツール](../move-audit/README.md) で再採点する。同一機で順番に実行し、処理時間・探索深さと評価損を比較する。直接対戦で手数上限に達した局は未決着として残す。

## 思考時間と高速化の分離

### 候補手と読み筋の取得

```sh
node research/shogi/analyze.cjs --model research/pretrain/models/1m.json \
  --sfen 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1' \
  --time-ms 2000 --lines 3
```

通常将棋の研究用API。最深の完了済み探索から上位候補、各候補の評価、考えた応手の列、探索深さをJSONで返す。指し手と読み筋にはUSI表記と画面表示用の日本語表記を付ける。点数は先手正、詰みは勝者と残り手数（双方の着手を1手ずつ数える）を返す。制限時間で探索が中断した場合は直前の完了結果を使う。候補手は指定した深さと時間内での探索順位。幻王の魔法を含む探索と対局画面への表示は別工程。

### 固定局面での品質比較

```sh
node research/shogi/quality.cjs "$work/fairy-stockfish" \
  research/pretrain/models/1m.json "$work/quality-1500.json"
node research/shogi/quality.cjs "$work/fairy-stockfish" \
  research/pretrain/models/1m.json "$work/quality-1500-sample2.json" 2
```

学習外64局面から機械的に選んだ重複のない24局面ずつの2組で、従来200ms、従来1500ms、新探索1500msを比較する。候補の順位表示用の複数候補探索はこの単独着手の比較に含めない。各方式が選んだ手に限定して教師の深さ8で再探索する。

### 対戦の着手ごとに両AIの読みを比較

[棋譜比較ページ](https://tokky0117.github.io/gen-oh/test/shogi-review.html)では、着手前の同一盤面を教師AIと自作AIで再解析した結果を並べる。実戦の着手、教師による着手自体の評価、両AIの上位候補の評価値と読み筋を手数ごとに確認できる。対戦時の思考設定と比較用の再解析設定はページ上部に表示する。

```sh
node research/shogi/benchmark.cjs --fairy "$work/fairy-stockfish" --model research/pretrain/models/1m.json \
  --training-report research/results/pretrain-1m.json --matches-only --startpos \
  --time-ms 1500 --fairy-time-ms 50 --output "$work/compared-match.json"
node research/shogi/review/run.cjs "$work/fairy-stockfish" research/pretrain/models/1m.json \
  "$work/compared-match.json" "$work/compared-review.json"
node research/shogi/review/build.cjs "$work/compared-review.json" "$work/shogi-review.html"
```

初期局面から先後を交代して2局を行う。比較用の教師AIは深さ8を上限とするMultiPV、自作AIは1秒の候補解析。評価の正負は先手視点にそろえる。教師AIの上位候補から外れた実戦の手は、同じ深さを目標に着手を固定して再採点する。候補が3手未満の局面は合法手数に応じて表示する。

### 従来の思考時間試験

100万局面ベンチマークで既に確保した学習外の通常将棋64局面を [固定データ](budget-positions.json) から読む。従来の探索と同じ候補・延長条件で、差分評価と同一局面の探索結果の再利用を個別に切り替える。各方式を50・200・500msで試す。探索結果を再利用するときは残り深さも一致させる。

```sh
taskset -c 2 node research/shogi/budget.cjs \
  --fairy "$work/fairy-stockfish" --model research/pretrain/models/1m.json \
  --output "$work/budget-1m.json"
```

各局面で教師の候補全体の評価と、着手を一つに固定した評価を、同じ深さ8で比較する。400cp以上の評価損は双方が数値だったケースで集計し、新たに詰みを許した手と詰み筋を逃した手は別に数える。指し手を返す実測時間の中央値・p95と到達深さも記録する。参照採点は思考時間の測定から外し、計測順は局面ごとにずらす。

対戦だけを行う場合は `--matches-only --time-ms 500` を指定する。教師側だけの思考予算を固定する比較では `--fairy-time-ms 50` を加える。指定がなければ双方に同じ予算を与える。

### iPhoneの応答時間

iPhoneのSafariで [試作環境の計測ページ](https://tokky0117.github.io/gen-oh/test/shogi-latency.html) を開き、「計測する」を押す。同じ通常将棋AIをWeb Workerで動かし、固定12局面について50・200・500msの各予算を測る。表示する応答時間は、Workerへの送信から指し手の受信まで。アプリの描画や通信を含む対局全体の時間は別途確認する。結果は端末内に表示し、必要に応じて「結果をコピー」で共有する。

### 玉の安全性補正（研究用・未採用）

`node --test research/shogi/king-safety.test.cjs` で反転対称性と固定深さの予備試験を再現する。教師による独立採点は以下の2組で実行する。従来の1.5秒探索と補正あり1.5秒探索を同じ条件で比較する。既定のAIは変更しない。

```sh
node research/shogi/king-safety-quality.cjs "$work/fairy-stockfish" research/pretrain/models/1m.json "$work/safety-sample1.json" 1
node research/shogi/king-safety-quality.cjs "$work/fairy-stockfish" research/pretrain/models/1m.json "$work/safety-sample2.json" 2
```

## CPU選択式の通常将棋対戦研究環境

- [公開研究版](https://tokky0117.github.io/gen-oh/test/shogi-arena.html): 100万局面現行探索、100万局面新探索、玉の安全性補正（未採用）、10万・1万局面モデル。先後選択、0.5/1.5/3/5秒。通常将棋のみ。実戦評価と候補・読み筋、棋譜JSONを表示する。現行探索の候補表示は別の1秒再解析であり、実戦候補と同一ではない。
- 教師AIは外部バイナリを配布せず、既存の同一教師（Fairy-Stockfish 14 LB classical、SHA-256固定、1スレッド、Hash 1MiB）をローカルHTTP研究ランナーから呼び出す。深さ8上限MultiPV3、合法手の中の第1候補を着手。公開版では教師選択を無効化し、代替AIで偽装しない。

```sh
node --test research/shogi/arena/worker.test.cjs
node research/shogi/arena/server.cjs "$work/fairy-stockfish"
# 同じPCのブラウザで http://127.0.0.1:8765/ を開く
```

ローカルランナーはループバックにのみバインドし、外部エンジン配布やゲーム本体への統合をしない。公開版で教師AIを有効にするには、ブラウザの共有メモリ条件・配布方法・GPLv3対応を別途確認し承認を得る。持将棋・入玉宣言は未対応。実機・実教師での新規対局は未検証。

教師AIのiPhone利用準備: [ブラウザ互換性診断](https://tokky0117.github.io/gen-oh/test/teacher-probe/) は外部AIを含まない独立ページ。公開版での教師対戦は未実装。詳細は [WASM研究](../wasm/README.md)。

追記: 玉安全性の独立48局面比較に現行3秒を対照群として追加。GitHub Actions `Shogi custom AI quality` で24局面ずつ2サンプルを自動実行する。400/800cpの評価損・詰み・深さを記録。既存モデルの重み・既定探索は不変。CI結果待ち。
