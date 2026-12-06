# 幻王 AI の事前学習

教師は [Fairy-Stockfish 14 largeboard](https://github.com/fairy-stockfish/Fairy-Stockfish/releases/tag/fairy_sf_14)、classical、1スレッド、Hash 1 MiB。静的ラベルは USI の `eval`、探索ラベルは `go depth 4`。どちらも先手正の cp にそろえる。探索ごとにハッシュを初期化する。王手中の静的ラベルと教師の詰み・合法手なしは欠測として数える。

現行の幻王エンジンで合法手・魔法の結果を生成する。固定 seed の擬似対局を一定間隔で採取し、同一 SFEN と先後反転相当を全体で除外する。ゲーム番号で学習・検証を分け、両ラベルが数値の学習局面を両モデルに共通で使う。モデルは駒種・配置・持ち駒・手番を入力とする線形リッジ回帰。教師は通常将棋として SFEN を読み、幻王の MP や魔法を評価しない。

検証では、ペアが取れた独立局面で静的・深さ4を比較する。最初の1万局面に含まれる固定の検証サブセットに深さ6の教師ラベルも付け、段階間で同一の比較対象を維持する。さらにそのうち128局面で、幻王側の2手探索から各モデルを呼ぶ。通常手と魔法を幻王が生成し、魔法は各結果を等確率で平均する。研究探索の幅は各層で通常手4・魔法2。旧評価を候補順に使い、葉評価に学習済みモデルを使う。MPは行動の合法性と遷移に反映し、MP単体の得点係数は暫定的に0。教師の深さ6は通常将棋の比較基準であり、幻王での棋力は自己対戦で別途検証する。

## 再現手順

Node.js 24、Python 3.12、NumPy 2.3.5 で試験。リポジトリルートで実行する。以下は初回1万局面。次は `count=100000`、次いで `count=1000000` とし、同じ作業ディレクトリと教師を使えば済んだラベルのブロックを再利用する。各段階は前段階の局面を同じ順序で含み、モデルを全件から再推定する。

```sh
work=/tmp/genoh-pretrain
mkdir -p "$work"
curl -fL -o "$work/fairy-stockfish" https://github.com/fairy-stockfish/Fairy-Stockfish/releases/download/fairy_sf_14/fairy-stockfish-largeboard_x86-64
echo "41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99  $work/fairy-stockfish" | sha256sum -c -
chmod +x "$work/fairy-stockfish"

count=10000
node research/pretrain/positions.cjs "$count" "$work/positions-$count.jsonl" 8
python3 research/pretrain/label.py "$work/fairy-stockfish" "$work/positions-$count.jsonl" "$work/cache" "$work/labels-$count.jsonl" --count "$count" --workers 8
OPENBLAS_NUM_THREADS=2 python3 research/pretrain/train.py "$work/labels-$count.jsonl" "$work/model-$count.json" "$work/report-$count.json" "$work/fairy-stockfish"
node research/pretrain/probe.cjs "$work/labels-$count.jsonl" "$work/model-$count.json" "$work/report-$count.json"
```

再開時は同一ブロックを利用するため、1つの作業ディレクトリで段階を順に実行する。局面数は教師に提示した盤面数で、両ラベルが揃う学習件数は集計を参照。学習済みパラメータと集計を Git に保存する。

100万局面は [GitHub Actions](https://github.com/Tokky0117/gen-oh/actions/workflows/ai-pretrain.yml) でも実行する。生成データの先頭10万局面を記録済みのSHA-256と照合する。成功時はモデルと集計を `develop` にコミットする。

- 1万局面の[モデル](models/10k.json)と[実測結果](../results/pretrain-10k.json)
- 10万局面の[モデル](models/100k.json)と[実測結果](../results/pretrain-100k.json)
- 100万局面の[モデル](models/1m.json)と[実測結果](../results/pretrain-1m.json)
