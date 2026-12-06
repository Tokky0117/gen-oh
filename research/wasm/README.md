# WASM単体研究（取り込み未承認）
公式 npm package 1.1.12 のみを検証用ランナーに導入し、公開用ディレクトリには含めない。
ローカル HTTP サーバーで Chromium / WebKit の COOP/COEP 有無を比較する。
前回の28局面を使用し SFEN 往復、評価取得、王手時の欠測、評価順序を検証する。
容量はパッケージの3ファイルの非圧縮サイズ。タイミングはLinux上のヘッドレスブラウザ値でありiPhone実測ではない。
メモリ: 上流src/emscripten/Makefileでは初期128MiB、最大2GiBの設定（実際の使用量ではない）。
Threads=1でも現行上流ビルドはpthread/共有メモリを必要とする。非共有メモリ版は独自ビルドの研究が必要。
参考:
- https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/nnue/src/emscripten/Makefile
- https://github.com/orgs/community/discussions/13309
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy
- https://www.gnu.org/licenses/gpl-faq.html
GPLv3: 公開WASMの対応ソース・ビルド手順・ライセンス表示等が必要。独自コードとの結合形態に応じた適用範囲は未確定。公開リポジトリであることだけでは十分でない。ユーザー承認なしに配布やライセンス変更をしない。
