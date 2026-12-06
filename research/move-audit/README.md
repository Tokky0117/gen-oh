# 通常将棋の着手前後の評価

[対戦ベンチマーク](../shogi/README.md)の全棋譜を再生し、両AIの各手の直前・直後を Fairy-Stockfish 14 LB classical の同じ深さで採点する。評価の符号は先手正に統一し、評価損は指した側の視点で計算する。同じ局面から候補を実際の着手だけに制限した評価も求め、教師が選んだ手との差を確認する。採点のたびに探索ハッシュを初期化する。詰み評価はcpに換算せず、新たに詰みを許した手や、参照時点での詰み筋を失った手を別に数える。評価は各SFENを独立に読むため、履歴に依存する千日手の点数は反映されない。

各エンジンについて、評価損200・400・800cp以上の回数と、数値評価が前後で揃った着手に対する割合を出す。着手を固定した再探索でも同じ閾値以上の差が出た件数を併記する。閾値は試験用。着手後に相手の探索が深さ分だけ進むため、着手前後の差だけで指し手の良否を断定しない。自作AIの静的評価も前後で保存し、教師が見つけた損を自作AIが何点と見積もっていたかを確認できる。

```sh
node research/move-audit/audit.cjs \
  --fairy "$work/fairy-stockfish" \
  --model research/pretrain/models/100k.json \
  --match research/results/shogi-100k-games.json \
  --output "$work/move-audit-100k.json"
```

入力には対局の着手列を含むベンチマークの完全版JSONを使う。100万局面モデルでは、[比較実行](https://github.com/Tokky0117/gen-oh/actions/runs/47591182021)の成果物 `gen-oh-shogi-1m` 内のJSONと、`research/pretrain/models/1m.json` を指定する。
