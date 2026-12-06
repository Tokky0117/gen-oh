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

## 専用版ソース候補（未承認）
未使用の旧探索・評価を生成物から除外し、専用版のルール・UI・SFEN・接続・Worker・SW・生成スクリプトを一時領域にまとめ、HTML再生成のSHA-256照合を行う。上流固定ソースと併せて提供する候補。ユーザーへの承認案は、この通常将棋専用版をGPLv3の条件でGitHub Pagesに配布し、必要な専用版コードとエンジンのソース・著作権・ライセンスを提供すること。幻王全体や旧モデルのライセンス変更は対象外。共通コード等への適用範囲や権利・対応ソース完全性は別途確認。承認までは配布しない。

## D18/D19で旧公開案停止
通常将棋専用公開ではなく幻王開発環境内のモードとして統合。Private化確認済み、本人限定Cloudflare無料環境のみ使用する。GPL文書、著作権、出典、ビルド手順、NNUE情報、アプリ内表示を管理。第三者配布はしない。詳細は [運用方針](../../docs/OPERATING_POLICY.md)。

## D20
非公開・Cloudflare案を撤回し、GitHub Pagesに戻す。通常将棋専用ページではなく幻王の開発環境に統合する方針は維持。GPLv3適用範囲・対応ソース提供・著作権表示等の確認前はエンジンの配信を行わない。

D18統合試験版: genoh-stage.cjsで既存幻王UIの通常将棋/幻王選択とGPL/著作権表示、ソース候補からのHTML再生成照合を用意。配布条件・適用範囲の確定前はPages配信なし。

## D18/D20 統合版の公開準備（2026-12-06、承認前）
- 参照: GNU GPLv3 §§1,5,6(d) https://www.gnu.org/licenses/gpl-3.0.html 、FSF FAQ https://www.gnu.org/licenses/gpl-faq.html 、ライセンス適用方法 https://www.gnu.org/licenses/gpl-howto.html 、上流固定版 https://github.com/fairy-stockfish/fairy-stockfish.wasm/tree/b2e693ef1e111233ce3fb40685921708b3276ed6 。GNU本文の直接取得は失敗したため、GNU/GCCの掲載本文・FAQ検索結果および固定上流資料を参照。結合物の範囲は法的に未確定。
- WASMをブラウザへ配布する場合は対応ソースを同等のアクセスで無料提供。直接JS APIでエンジンを利用するため、別ファイルだけを理由に独自コードのGPL除外を断定しない。
- 安全側の提案: 統合版のルール/UI/SFEN/魔法MP戦略/接続/SW/ビルド手順をGPL-3.0の条件で配布する。旧自作AI検索・評価・モデル、独立ツール、他の履歴は配布パッケージに含めず、一律のライセンス変更はしない。共通部分の権利・適用範囲も確認する。ユーザーの許諾を得るまで新規ライセンス付与なし。
- 候補アーカイブを同一配信ディレクトリに置く技術試験を追加。上流のバージョン・著作権・ライセンス・ハッシュ・固定ソース・ビルド手順、NNUE無効を明示。配信物の再構築は上流npmバイナリをコピーする方法であり、上流C++の再コンパイル検証ではない。配布に必要な権利・対応ソース完全性・新CIの確認が残る。

## 2026-12-06 引き継ぎ再確認
固定上流の [Copying.txt](https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/b2e693ef1e111233ce3fb40685921708b3276ed6/Copying.txt) §§1,5,6(d)、[Makefile](https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/b2e693ef1e111233ce3fb40685921708b3276ed6/src/emscripten/Makefile)、[CI](https://github.com/fairy-stockfish/fairy-stockfish.wasm/blob/b2e693ef1e111233ce3fb40685921708b3276ed6/.github/workflows/ci.yml) を直接取得。npm公開用ビルドは Emscripten 2.0.26、ARCH=wasm、embedded_nnue=no、既定wasm_simd=yes。EM_COMMIT/EM_UPSTREAMはgitメタデータに依存するため、tarからのコンパイルでは明示指定や取得手順の記載が必要。配布対象のバイナリとの同一性は未検証。統合版の配布候補ソース再生成と取得はCI 47612531613で成功。独自コードへのGPLv3適用許諾と対応ソース完全性の確認までは公開しない。

## 上流WASM再構築検証の追加（2026-12-06）
- 固定版ソースtar.gzをEmscripten 2.0.26のDocker環境で直接ビルドする `research/wasm/rebuild-upstream.sh` を追加。npm版の実行時ID（upstream空欄）に合わせ、git情報を明示。SIMDあり・embedded_nnue=no、上流コード改造なし。
- 独立CIでnpm配布物5ファイルのSHA-256・サイズ一致を記録し、再ビルドWASMの28局面をChromium/WebKitで検証する。ハッシュ不一致を成功と解釈しない（動作試験と別に報告）。新CI結果未確認。GitHub Pagesへの配信処理は変更しない。

## 2026-12-06 上流再構築・統合オフライン試験結果と修正
- [再構築CI 47617103419](https://github.com/Tokky0117/gen-oh/actions/runs/47617103419) 成功。固定tarからEmscripten 2.0.26でコンパイル、Chromium/WebKitのSW分離で各28/28局面、初期第1候補7g7f・92cp。worker/Copying/AUTHORSはnpm版と一致、JS/WASMは不一致（WASM 1,636,299 vs 1,636,293 bytes）。ビット同一性は未達、GPL対応ソースの完全性の判断とは区別。実測ハッシュは [結果JSON](../results/fairy-source-rebuild-first.json) に保存。
- [統合CI 47617103364](https://github.com/Tokky0117/gen-oh/actions/runs/47617103364) と47617014628はオフライン試験失敗。両ブラウザでnormal !== genoh。新規オフラインページだけconfirmのaccept処理がないためPlaywrightが既定で取り消すと推定。アプリ本体のバグとは未確定。両ページに同じdialog処理、confirmの記録・承認、切替後mode/records/MP/魔法UIの明示検査、失敗スタックを追加。再試験結果未確認。
- D22のルール改訂記録は維持。main、旧AI、調整ツール、公開配信設定は変更しない。GPL付与の明示許諾は保留し、統合WASMは未配信。

## 2026-12-06 統合オフライン合格・ソースビルド版配布候補
- [CI 47619554241](https://github.com/Tokky0117/gen-oh/actions/runs/47619554241) 全工程成功。Chromium/WebKitで両モードのオンライン・配信元切断後のCPU応手、切替confirm、9キャッシュ資産、12ファイル再生成・ソース取得照合。幻王オンライン1034/2238ms、オフライン105評価。Chromiumはofflineエミュレーション併用、WebKitは配信元切断のみ。iPhone実機・完全対局未確認。
- npmとビット不一致のため、配布候補は固定ソースから自らコンパイルしたWASMを優先して検証する方式を追加（正式採用・公開未実施）。従来npm候補も維持。ソース由来・ビルド条件・実物ハッシュを記録し、ソース候補アーカイブに独立再コンパイルスクリプト、比較基準、結果を同梱。実際の配信ファイル全件のHTTP取得・SHA-256照合を追加。新CI未確認。反復コンパイルのビット同一性は未検証。
- 旧AI開発停止、main変更なし、Cloudflareなし、公開ゲート・独自コードGPL付与の明示承認待ちを維持。実配布は行わない。

## 2026-12-06 ソースビルド統合合格・Pages構成試験
- [CI 47619972472](https://github.com/Tokky0117/gen-oh/actions/runs/47619972472) 全工程成功。固定ソース由来WASMで28/28局面、両モードオンライン・配信元切断後応手、全配信ファイルHTTPハッシュ照合、12ファイル再生成。Chromium/WebKit幻王831/1828ms、オフライン105評価。再コンパイル間のJS/WASMハッシュ不一致も確認。実測は research/results/genoh-source-built-pass.json。配布時は同一ジョブで生成・検証した実物をソースと組で扱う。再生成手順は同じバイナリを使用する照合用であり、新たなコンパイルのビット同一を保証しない。
- Pages実パス /gen-oh/test/ から子ディレクトリ teacher-arena/ の統合版への導線を一時領域で生成する公開前ドライランを追加。mainの既存ビルドスクリプトを読み取り利用し、ルートと独立調整ツールのファイルハッシュ不変を確認、通常・幻王・オフライン試験を行う。旧試作はlegacy.htmlに保存する案。旧TEST SWの退役案は一時領域のみであり、既存インストール済み端末の更新試験は未実施。新CI未確認。実際のPagesワークフロー・main・旧AI資産は変更なし。
- GPL付与の明示許諾待ち。統合版WASMの公開・ライセンス付与は未実施。

## 2026-12-06 Pages構成合格・旧PWA更新試験追加
- [CI 47620818779](https://github.com/Tokky0117/gen-oh/actions/runs/47620818779) 成功。実パス /gen-oh/test/ 導線、ルート・調整ツール非分離とファイル不変、オンライン・配信元切断後応手、ソース/ハッシュ検査に成功。幻王1860/2983ms。再構築JS/WASMは直前47619972472と同じハッシュだったが、過去の再構築とは異なるため一般的なビット再現性は未確定。結果JSON research/results/genoh-pages-dry-run-pass.json。
- 前回の旧TEST SW退役案では既存ホーム画面のstart_url /test/index.htmlをオフラインで開けないため、親スコープは起動ページと既存manifest/iconだけをキャッシュするランチャーSWに置換する案に修正。子WASM SWと分離。旧試作・旧SWを一時スナップショットに保存し、同じブラウザcontext内で旧版インストール→新版配信→旧キャッシュ整理・無関係キャッシュ保持→従来start_urlからオフライン再起動/両モードCPU応手を検証する。新CI未確認。実機ホーム画面からの更新は未確認。実際のPagesワークフローは変更なし。
- GPL独自コード適用明示許諾待ち。main、自作AI、調整ツール変更なし。実配布は行わない。

## 2026-12-06 旧PWA移行合格・継続対局回帰試験
- [CI 47621691096](https://github.com/Tokky0117/gen-oh/actions/runs/47621691096) 全工程成功。旧キャッシュ削除・ランチャーキャッシュ・無関係キャッシュ保持・既存start_urlからのオフライン通常/幻王CPU応手を両ブラウザで確認。幻王951/2011ms、105評価。結果 research/results/genoh-pwa-migration-pass.json。実機ホーム画面未確認。今回のWASMは最初の再構築と同一、直前2回とは異なる。
- 各モード初回応手後に追加3応手、棋譜/履歴/手番/エンジン確認、待ったによる局面復元、新規対局によるリセットを試験する回帰テストを追加。実行結果未確認。完全対局・特殊局面・改訂魔法ルールは今後の検証。
- 公開承認に必要な独自コードの適用範囲、配布方式、除外範囲を docs/INTEGRATED_RELEASE_APPROVAL.md に整理。これは承認書案であり、ライセンス付与・公開を行うものではない。ユーザーの明示許諾待ち。main・自作AI・調整ツール・実公開ワークフロー変更なし。

## 2026-12-06 D23 統合開発版公開・GPLv3明示承認
ユーザーは「幻王統合開発版の独自コードをGPL v3で提供し、developブランチをGitHub Pagesへ一般公開することを承認する。Fairy-Stockfishの公式利用条件およびGPL v3第4条・第5条・第6条に基づき、必要なライセンス表示、著作権表示、対応するソースコードの提供を行うこと。第三者によるGPL対象コードの利用・改造・再配布を認めるものとする。」と明示。D23として記録。対象は統合版のUI・ルール・戦略・接続・起動/SW・ビルドの配布対象コードに限定。旧AI/モデル/データ・独立調整ツールへの一括許諾なし。main未承認。
- 上流固定版のCopying.txt §§4,5,6を再取得し、統合対象コードに既存第三者表記・外部素材依存がないことを確認した範囲で、GPL-3.0-only、著作権・統合変更日・無保証・上流AUTHORS/原文・対応ソースの同一場所無償提供を実装。GNU公式サイトの直接Web取得は失敗したが固定上流の原文は取得成功。法的適合の保証ではない。
- Pages developワークフローで、承認ファイル検査、固定ソース再コンパイル、同一実物のアーカイブ/ハッシュ、両ブラウザ試験合格後にのみ /test/ にコピーするゲートを追加。既存root/調整ツールのハッシュ不変を検査。実公開結果未確認。mainの旧ワークフローは変更していないため、transform-toolからの既定ブランチworkflow_run等が旧配信物で上書きする可能性あり。今後の運用で確認が必要。

## 2026-12-06 初回統合公開失敗・ランナー修正
- [公開CI 47622722315](https://github.com/Tokky0117/gen-oh/actions/runs/47622722315) のbuild失敗、deployスキップ。WASM固定ソースのコンパイル成功後、Playwright 1.56.1 が ubuntu-latest の Ubuntu 26.04 x64 をサポートせずブラウザ導入失敗（"Playwright does not support chromium on ubuntu26.04-x64"）。ゲームの公開用ブラウザ試験には到達していない。
- 公開buildを既存研究CIと同じ ubuntu-24.04 に固定。PlaywrightやGPL条件・検証ゲートは維持。再配信結果は未確認。研究CI 47622722358/47622722377および互換性CI 47622722288 は成功。前回回帰試験47622247878で両モード各追加3応手・待った・再対局に成功。
- main・調整ツール・旧自作AIは変更しない。D23承認は有効。統合版の初回公開は未成功。
