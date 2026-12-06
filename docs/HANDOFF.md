# 幻王 開発引き継ぎ（2026-12-06 JST）

## 確定方針
- D17/D18/D20。GitHub Public、GitHub Pages無料、Cloudflare不要。カード登録なし。
- Fairy-Stockfish正式採用。幻王開発環境内で通常将棋と幻王を切替。将棋思考は共通エンジン、魔法・MPは独立戦略層。
- 自作将棋思考AIの学習・改善・比較は再指示まで停止。過去資産を保存。
- developのみ開発。本番mainへの反映、独自コードのライセンス付与は別途明示承認。
- GPLv3対応ソース・著作権・バージョン・ビルド・NNUE・アプリ内表示の管理を継続。配布条件確認前はWASMをPages配信しない。

## ブランチと稼働
- main: cda6025b8981d0752246ac40400d3706e8e6dbc7（確認時点。今回の統合変更なし）
- develop: 9d18892bd22c2215aea97e99e1006a07c32ae3b6（統合試験済みコード。この文書追記コミットが続く）
- transform-tool: 52969567ae8c90304a1d4d56c86d51b5088ea19b
- 開発URL: https://tokky0117.github.io/gen-oh/test/
- 調整ツール: https://tokky0117.github.io/gen-oh/tools/transform/
- 本番案内: https://tokky0117.github.io/gen-oh/
- Pages再設定後の配信成功: 47611464098 attempt 2。最新確認の配信47611969522も成功。公開版は従来試作で統合WASM未配信。iPhoneで復旧表示未確認。

## 実装・検証
- research/wasm/genoh-build.cjs（既存UIから統合版生成）、genoh-strategy.js、genoh-bridge.js、genoh-stage.cjs、genoh-unit.test.cjs、genoh-browser-test.cjs。
- Fairy-Stockfish WASM 1.1.12、上流 b2e693ef1e111233ce3fb40685921708b3276ed6、NNUE無効、1スレッド、Hash 1MiB。Service Workerで分離。
- 通常将棋はエンジン第1候補。幻王は通常候補3手、全合法変身結果（深さ4、MultiPV1）の等確率期待値＋MP差の暫定比較。王手中の変身禁止、違法候補除外。旧自作探索を生成版から除外、失敗時の旧AIフォールバックなし。
- [CI 47611969570](https://github.com/Tokky0117/gen-oh/actions/runs/47611969570) 全ステップ成功。通常将棋1回の評価、幻王19魔法候補・105回評価。Chromium 970ms、WebKit 1847ms。両方の初回CPU着手・モード切替成功。完全対局やiPhone性能の保証ではない。[結果JSON](../research/results/genoh-integration-first-pass.json)。
- 最初の統合CI 47611939256は失敗、manifest修正後に上記成功。専用通常将棋版の配信元停止後再起動・着手も両ブラウザ成功。統合版のオフラインは別途確認。
- 現行幻王の敵駒対象・等確率、MP係数は暫定。味方駒対象・強さ依存確率・MP100/回復3/10などD11–D13の改訂仕様未統合。詰み値換算・深さ差未校正。持将棋未実装。

## 次工程（優先順）
1. GPLv3の適用範囲・実際に配る固定版の対応ソース・ビルド手順・ライセンス付与権限を一次資料で確認し、必要な承認を整理する。単にPublicにしただけでは充足しない。
2. 配布条件確定後、既存/test/の幻王開発環境へ統合版を配信。旧URL・独立調整ツール・本番ゲートを維持。iPhone実機で両モード確認。
3. 変身確率調整ツールと改訂ルールの仕様確定後に統合。MP・魔法期待値、長い対局・特殊局面・オフラインを検証。自作将棋エンジンは改良しない。

作業前に AGENTS.md、README.md、docs/DECISIONS.md、docs/ROADMAP.md を読み直す。作業ごとにMDと実測記録を更新する。

## 2026-12-06 15:12 JST 引き継ぎ・配布前検証
- ユーザーは GPLv3 配布条件確認後の統合版公開を指示。main は別承認、自作将棋AI停止、Public / Pages無料 / Cloudflareなしを再確認。独自コードのGPL付与の明示許諾は従来の承認ゲートに従い未取得。
- 開始時 develop `6869ad7803f6de317b345930987885a6d4c24ad9`、main `cda6025b8981d0752246ac40400d3706e8e6dbc7`。CI [47612531613](https://github.com/Tokky0117/gen-oh/actions/runs/47612531613) 全工程成功。Chromium/WebKitとも通常1回、幻王19魔法候補・105評価、1255ms/2680ms、再生成12ファイル照合・両ソースアーカイブ取得成功。公開CI [47612531577](https://github.com/Tokky0117/gen-oh/actions/runs/47612531577) は従来試作（WASM未配信）。
- 統合版の配信元切断後、新規ページで通常・幻王それぞれのCPU応手を確認するテストを追加。Chromiumはブラウザofflineも併用、WebKitは配信元切断のみ。新試験はコミット時点で未実行。実機・完全対局も未確認。
- 上流固定版の Copying.txt §§1,5,6(d)、README、Makefile、docker-compose、CI、package.json を確認。対応ソース同等アクセス・無償提供・著作権とライセンス維持が必要。直接JS連携のGPL適用範囲は別ファイルだけでは確定できず、配布対象のUI・ルール・戦略・接続・ビルドをGPLv3で許諾する安全側の方針を提案（未承認）。上流WASMの独立再コンパイル未検証。配布ゲート維持。

## 上流WASM再構築検証の追加（2026-12-06）
- 固定版ソースtar.gzをEmscripten 2.0.26のDocker環境で直接ビルドする `research/wasm/rebuild-upstream.sh` を追加。npm版の実行時ID（upstream空欄）に合わせ、git情報を明示。SIMDあり・embedded_nnue=no、上流コード改造なし。
- 独立CIでnpm配布物5ファイルのSHA-256・サイズ一致を記録し、再ビルドWASMの28局面をChromium/WebKitで検証する。ハッシュ不一致を成功と解釈しない（動作試験と別に報告）。新CI結果未確認。GitHub Pagesへの配信処理は変更しない。

## 2026-12-06 上流再構築・統合オフライン試験結果と修正
- [再構築CI 47617103419](https://github.com/Tokky0117/gen-oh/actions/runs/47617103419) 成功。固定tarからEmscripten 2.0.26でコンパイル、Chromium/WebKitのSW分離で各28/28局面、初期第1候補7g7f・92cp。worker/Copying/AUTHORSはnpm版と一致、JS/WASMは不一致（WASM 1,636,299 vs 1,636,293 bytes）。ビット同一性は未達、GPL対応ソースの完全性の判断とは区別。実測ハッシュは [結果JSON](../research/results/fairy-source-rebuild-first.json) に保存。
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

## 2026-12-06 通常将棋の実戦不具合修正
- 公開CI 47623590331 は2026-12-06 16:39 JSTに成功。公開後、ユーザーが通常将棋の棋力不足と「WASM: bestmove does not match first candidate」を報告。旧パーサーは最後の完全なMultiPV集合の第1候補とbestmoveの同一性を強制し、途中出力と最終決定の差で対局停止する設計だった。実際の失敗局面・生ログ未取得のため、個別の不一致発生条件は未確定。
- 参考: PyChessの browserSearchBackend.ts / analysisPracticeEngine.ts（https://github.com/pychess/pychess-variants/tree/master/client/analysis）は最終着手とinfoの分離、棋譜付きposition、readyバリアを使用。コードの転載ではなく方式を参照。固定上流ucioption.cppでSkill Level=20、UCI_LimitStrength=falseの既定を確認し明示設定。
- bestmoveを唯一の最終着手として検証し、対応する実測評価を候補先頭へ。完全一致がない場合に別の手へ置換しない。選択手の正確な評価がない場合はその手だけを再評価。違法・欠落bestmoveは停止。通常将棋は初期SFEN＋棋譜で送信、searchmoves制限なし、対局中のusinewgameリセットなし。幻王の分岐探索は従来通り。NNUE/探索深さ/ハッシュは据置。合成USI不一致・境界評価・違法手の回帰試験、複数手のエンジン棋譜再生SFENとUI局面照合を追加。新CI未確認。棋力問題の解消は未実測、実戦棋譜による同一局面比較・完全対局が残る。
- D23の配布ゲート維持。main・旧自作AI・調整ツール変更なし。

## 2026-12-06 D24 公開ワークフローの競合修正
- ユーザーは、mainのゲーム本体を変更せず、公開ワークフローのみ修正して調整ツール更新による統合版上書きを防ぐ提案に「了解。進めて」と承認。今回の承認は .github/workflows/pages.yml の同期のみ。本番ゲームの反映承認ではない。
- 原因: transform-toolの検証成功47625902523を受け、既定ブランチmainの旧workflow_runが実行され、公開CI 47625916485が旧試作を配信した。直前の統合版修正公開47625501762は成功済み。develop公開47625858036は独立ツール検証で初回失敗したが再実行（attempt 2）は成功。mainは当時 cda6025b8981d0752246ac40400d3706e8e6dbc7 のまま。
- 両ブランチのpages.ymlを同一内容に統一し、main/ develop push・成功したtransform-tool workflow_run・手動実行のすべてで同じ公開処理を使用。rootはmain、testはdevelop、toolsはtransform-toolから生成。D23承認ファイルの欠落・不一致はビルド停止（旧版への暗黙フォールバックを禁止）。Ubuntu 24.04、固定上流再コンパイル、GPLソース同梱、Chromium/WebKit試験、実物ハッシュ照合、ルート・調整ツール保護を維持。
- mainへの変更対象は上記YAML一件のみ。今後公開ワークフローを更新する場合も両ブランチの同期を要する（main変更は別途承認）。今回のCI再公開結果・実機動作は未確認。
