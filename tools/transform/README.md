# 変身確率調整ツール

専用ブランチ transform-tool。公開URL: https://tokky0117.github.io/gen-oh/tools/transform/

前回のHTML修正版を基にした独立ページ。初期値は同版（歩10、香15、桂20、銀35、金40、角・飛70、係数4、対象銀）。成駒の値は未調整。NG除外、再正規化、JSONの入出力、王手中禁止。盤面の合法性は自動判定しない。ゲーム本体は変更しない。

`node tools/transform/test.cjs` で確率テスト。Pagesはmain/develop/transform-toolを一括公開する。
