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

## Pages向けオリジン間分離研究（2026-12-06）

対象は独立ディレクトリ `/test/teacher-probe/` のみ。Service WorkerでCOOP: same-origin、COEP: require-corp、CORP: same-originを付加し、再読み込み後にWindow・Worker間で共有WebAssemblyメモリとAtomicsの往復を検証する。ゲーム本体のService Workerやキャッシュは変更しない。公開するのは診断コードのみで、外部AIは配布しない。

[互換性診断ページ](https://tokky0117.github.io/gen-oh/test/teacher-probe/)。成功は教師AI実行の必要条件の一つで、起動・対局・棋力を保証しない。GitHub PagesとiPhone Safariでの実測は未取得。

研究用CIでは公式WASM 1.1.12を非公開のローカルHTTPサーバーで、ヘッダーなし・直接ヘッダーあり・Service Worker経由の3条件、Chromium/WebKitで比較する。28局面の静的評価に加え、通常将棋の深さ8・MultiPV3の候補と読み筋を合法手照合する。WASMは既存のネイティブ教師と同一バイナリ・同一バージョンではない。別途、既存のSHA固定ネイティブ教師に対する対戦画面の実ブラウザ試験（CPUが先手、計3手）を行う。結果はActionsにJSON保存する。

参考: [MDN COOP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)、[MDN COEP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy)、[Service Workerによる分離方式の先行例](https://github.com/gzuidhof/coi-serviceworker)、[GNU GPL FAQ](https://www.gnu.org/licenses/gpl-faq.html)。外部AIの公開配布は対応ソース・ライセンス表示・結合形態の確認とユーザー承認を経る。今回は外部AI配布・本番変更なし。

追記: 2026-12-06、ユーザーのiPhone実機で共有メモリ診断が成功（[JSON](../results/iphone-teacher-probe.json)）。[研究CI](https://github.com/Tokky0117/gen-oh/actions/runs/47604696224)のネイティブ教師ブラウザ試験は成功、WASM探索試験はタイムアウト。応答検出を修正し、失敗段階と直近の出力を記録する構成に変更。修正後のCI結果は未確認。

## WASM対戦研究（公開しない）

修正後の[CI](https://github.com/Tokky0117/gen-oh/actions/runs/47605124373)成功。WASMの同等性・iPhone実機は未確認。研究用サーバーは127.0.0.1に限定し、直接COOP/COEPを付与する。既存の対戦画面にWASM教師モードを追加し、公開ビルドでは選択不可のまま。実行: `node research/wasm/arena-server.cjs research/wasm/node_modules/fairy-stockfish-nnue.wasm`。ブラウザで http://127.0.0.1:18766/ 。自動試験: `node research/wasm/arena-wasm-test.cjs research/wasm/node_modules/fairy-stockfish-nnue.wasm /tmp/wasm-arena-report.json`。この新規対戦試験はCI結果待ち。

追記: [実対戦試験CI](https://github.com/Tokky0117/gen-oh/actions/runs/47605373496)成功。教師間の固定25局面比較は `compare-teachers.cjs NATIVE PACKAGE_DIR OUTPUT` で実行。実行結果待ち。[公開条件案](PUBLISH_PLAN.md)は未承認。

固定25局面比較成功（[結果](../results/teacher-comparison-25.json)）。静的公開候補のドライランは `stage-release.cjs PACKAGE_DIR SOURCE_ARCHIVE` でOS一時ディレクトリに生成し、`stage-release-test.cjs MANIFEST OUTPUT` でChromium/WebKit試験・削除する。配布不可の研究用生成物。新規CI結果待ち。

追記: [静的ドライランCI](https://github.com/Tokky0117/gen-oh/actions/runs/47606230190)成功。[結果JSON](../results/teacher-static-dry-run.json)。無料ブラウザ実行方式で研究継続、外部AIの公開・独自部分のライセンス変更は未承認。

D17: Fairy-Stockfish主エンジン採用。`stage-release.cjs PACKAGE SOURCE_ARCHIVE primary` で専用版を一時構築し、`primary-test.cjs MANIFEST OUTPUT` で探索深さ・オフライン再読み込みを試験。自作モデルなし、公開配布なし。CI結果待ち。

専用版初回CIはChromium成功、WebKitのオフラインreloadで失敗（[結果](../results/fairy-primary-first-run.json)）。再試験は配信元停止＋新規タブ、Chromiumのみオフラインエミュレーション併用。実機未確認。

再試験（47608058374）の失敗は自動試験のcontext寿命問題。明示contextへ修正、ソース候補から生成HTMLを再構築してSHA照合する処理を追加。新規CI未確認。
