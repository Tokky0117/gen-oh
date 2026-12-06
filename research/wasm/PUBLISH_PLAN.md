# 通常将棋の教師AI公開案（承認前）

2026-12-06。対象は通常将棋研究ページのみ。幻王の魔法・MPを含むゲーム本体やmainへの取り込みは別の承認対象。

## 確認済み
- npm `fairy-stockfish-nnue.wasm@1.1.12` の実行時IDは b2e693ef LB、Emscripten 2.0.26。上流GitHubタグ1.1.12がコミット `b2e693ef1e111233ce3fb40685921708b3276ed6` を指すことをGitHub APIで確認。
- [固定ソース](https://github.com/fairy-stockfish/fairy-stockfish.wasm/tree/b2e693ef1e111233ce3fb40685921708b3276ed6)、[ビルド手順](https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/b2e693ef1e111233ce3fb40685921708b3276ed6/src/emscripten/README.md)、[パッケージ定義](https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/b2e693ef1e111233ce3fb40685921708b3276ed6/src/emscripten/public/package.json)、[GPLv3原文](https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/b2e693ef1e111233ce3fb40685921708b3276ed6/Copying.txt) を確認。上流の定義はGPL-3.0で、AUTHORSとCopying.txtを含む。
- [WASM対戦試験](https://github.com/Tokky0117/gen-oh/actions/runs/47605373496)でChromium/WebKitの両方において先後の対戦、候補3手の取得と合法着手に成功。iPhoneは共有メモリまで成功し、WASM本体は未実測。
- ネイティブ教師はFairy-Stockfish 14 LB、WASMは異なるバイナリ。完全な同一性は未確認。初期局面以外の同等性試験を追加。

## 推奨案（未承認）
独立した /test/teacher-arena/ 内だけにService WorkerによるCOOP/COEPを適用。WASMを端末内で実行し、通常将棋CPUの選択肢として区別して表示。既存の自作AI5構成と評価表示を維持する。ネットワークは初回ロード用で、毎手のサーバー計算は不要。既存のURL・本番環境は保持。公開前に以下を満たす。

1. ネイティブ教師との差を固定局面で記録し、異なる場合もバージョンを明示。
2. npm実物のSHA-256、サイズ、AUTHORS、Copying.txt、上流コミットを記録。パッケージの再現ビルド確認は別途必要。
3. GPLv3第6条(d)に従う対応ソースの提供（必要なビルドスクリプト含む）、著作権・ライセンス表示、提供URLを整備し、配布継続中の入手可能性を確認する。[GNU FAQ](https://www.gnu.org/licenses/gpl-faq.html)参照。独自対戦コードとの結合形態によりGPLの適用範囲が変わり得る。現時点で独自部分のライセンス変更や配布可否を断定しない。
4. 対応範囲の承認後に、公開物のライセンス・ソース同梱検査とiPhoneでの実対戦確認を行う。研究ページの公開承認は本番ゲームへの採用承認ではない。

代替: ローカルのネイティブ教師HTTPブリッジは検証済みだがiPhone単体では利用不可。自作AIのみの公開版は現状維持可能。外部計算サーバーは無料・個人運用条件に合う継続的なサービスを未確認のため採用しない。費用や外部サービス契約なしで研究を継続。

本書は技術・配布条件の整理であり法的適合の確定判断ではない。

## 追加確認（2026-12-06）

固定25局面の第1候補、候補順、数値評価・詰み評価、第1候補読み筋が一致（[結果JSON](../results/teacher-comparison-25.json)）。WASM実行3ファイル合計1,703,887バイト。上流ツリーにgit submoduleはない。固定ソースアーカイブ、AUTHORS、GPLv3全文、ハッシュ確認、独立SWを含む静的公開ドライランを追加。生成は一時ディレクトリ内のみ、公開しない。ソース再現性・独自コードへの適用範囲・実機確認は未完了。公開への明示承認は得ていない。

## 静的公開試験結果

[CI 47606230190](https://github.com/Tokky0117/gen-oh/actions/runs/47606230190)成功。Chromium/WebKitで独立SWの分離、教師と自作CPUの切替、ライセンス等の表示、既存ページへの分離影響なしを確認。iPhone本体は未検証。Service Worker自体はブラウザ標準で利用料金なし。公開承認と独自コードへのGPL適用範囲、対応ソースの完全性は別の未解決事項。ゲーム本体の統合・本番反映は含めない。

## D17による変更
Fairy-Stockfishの採用・実装は承認済み。通常将棋専用版では自作モデルを含めず、深さ選択とオフライン用キャッシュを追加する。公開配布・独自コードのライセンス適用範囲は別途確認する。

## 専用版の公開範囲（提案・未承認）
D17により採用・実装は承認済み。公開対象を通常将棋専用ページのみに限定し、当該ページの生成に使用したルール・UI・接続コード・ビルド手順を対応ソース候補に含める案。必要な権利の確認とGPL適用範囲の明示承認後に配布する。既存の魔法・MPゲーム本体や自作モデルのライセンス変更は含めない。ただし共通コードへの適用関係は未確定で、切り離したことだけでGPL適用除外とは判断しない。Chromiumオフライン成功、WebKit再試験中。
