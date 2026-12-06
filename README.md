# 幻王（GEN-OH）

将棋×戦略RPG。通常の将棋にMPと魔法を加えた、iPhoneで遊べる個人用PWAを開発する。
現行試作は v0.2.1、自作簡易CPUとの対局が可能。正式版は未公開。
方針: Fairy-Stockfishを主将棋思考エンジンとして採用（D17）。自作将棋AIの開発は停止。幻王開発環境内の通常将棋・幻王両モードの統合試験版を生成（D18）。統合試験版はChromium/WebKitで両モードのオンライン・オフライン応手および旧PWA移行に成功（47621691096）。[公開承認（D23）](docs/INTEGRATED_RELEASE_APPROVAL.md)。統合開発版の初回公開成功（47623590331）。通常将棋の実戦不具合修正中。D20によりPublic・GitHub Pages無料運用に戻す。

## 環境
- **現行方針:** GitHub Public（確認済み）、GitHub Pages無料運用。Cloudflare不要。[運用・ライセンス方針](docs/OPERATING_POLICY.md)。
- Pages再配信成功（47611464098 attempt 2）。iPhoneでの表示未確認。
- [幻王 TEST](https://tokky0117.github.io/gen-oh/test/) — develop
- [幻王](https://tokky0117.github.io/gen-oh/) — main（正式公開前の案内）
- GitHub Actionsによる公開。ゲームの本番反映は明示承認後のみ。
- GitHub Pagesは公開サイトであり、個人専用アクセス制御ではない。

- [変身確率調整ツール](https://tokky0117.github.io/gen-oh/tools/transform/) — transform-tool（独立ページ）

- [通常将棋 AI対戦研究](https://tokky0117.github.io/gen-oh/test/shogi-arena.html) — CPU選択式（公開版は自作AI、教師AIはローカル研究版）

## 開発資料
- [AGENTS.md](AGENTS.md)：開発遵守事項・承認条件
- [CHANGELOG.md](CHANGELOG.md)：変更履歴
- [要件](docs/REQUIREMENTS.md) / [ゲーム仕様](docs/GAME_RULES.md) / [独自ルール改訂案](docs/GAME_RULES_DRAFT.md)
- [システム設計](docs/ARCHITECTURE.md) / [CPU設計](docs/CPU_ENGINE.md)
- [研究記録](docs/RESEARCH_LOG.md) / [研究データ](research/results/2026-12-06-baseline.json)
- [決定・承認履歴](docs/DECISIONS.md) / [進捗・計画](docs/ROADMAP.md)
- [公開・運用](docs/DEPLOYMENT.md)
- [研究コードの説明](research/README.md) / [取り込み方式案](research/integration-plan.md) / [WASM研究](research/wasm/README.md)

## 引き継ぎ
まず AGENTS.md と ROADMAP.md を読み、DECISIONS.md で承認状況を確認する。
最新の実装と文書が矛盾するときは、実装・検証結果を確認して明示的に訂正する。

## 2026-12-06 D23 統合開発版公開・GPLv3明示承認
ユーザーは「幻王統合開発版の独自コードをGPL v3で提供し、developブランチをGitHub Pagesへ一般公開することを承認する。Fairy-Stockfishの公式利用条件およびGPL v3第4条・第5条・第6条に基づき、必要なライセンス表示、著作権表示、対応するソースコードの提供を行うこと。第三者によるGPL対象コードの利用・改造・再配布を認めるものとする。」と明示。D23として記録。対象は統合版のUI・ルール・戦略・接続・起動/SW・ビルドの配布対象コードに限定。旧AI/モデル/データ・独立調整ツールへの一括許諾なし。main未承認。
- 上流固定版のCopying.txt §§4,5,6を再取得し、統合対象コードに既存第三者表記・外部素材依存がないことを確認した範囲で、GPL-3.0-only、著作権・統合変更日・無保証・上流AUTHORS/原文・対応ソースの同一場所無償提供を実装。GNU公式サイトの直接Web取得は失敗したが固定上流の原文は取得成功。法的適合の保証ではない。
- Pages developワークフローで、承認ファイル検査、固定ソース再コンパイル、同一実物のアーカイブ/ハッシュ、両ブラウザ試験合格後にのみ /test/ にコピーするゲートを追加。既存root/調整ツールのハッシュ不変を検査。実公開結果未確認。mainの旧ワークフローは変更していないため、transform-toolからの既定ブランチworkflow_run等が旧配信物で上書きする可能性あり。今後の運用で確認が必要。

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

## 2026-12-06 CPU強さ5段階（ユーザー指示）
- D24公開CI 47627898507/47627906868は両方成功。ユーザーは通常将棋が依然弱いと報告し、CPU強さ設定を要求。統合開発版の対戦形式の横に常時表示の5段階選択を追加。対局中、CPU思考中以外は局面・棋譜を維持したまま次のCPU手に反映。モードごとの既定は通常将棋=最強、幻王=中級（切替時に各選択を維持）。
- 通常将棋の入門/初級/中級/上級/最強は Skill Level 0/5/12/20/20、着手探索300/700/1500/3000/6000ms、MultiPV1、Hash32MiB、NNUE無効、Threads1。固定深さ8を廃止し、棋譜付きposition・無制限ルート探索を維持。選んだbestmoveは独立した候補解析（Skill20、MultiPV最大3、500ms）によって変更しない。評価不足時は選択手のみ追加500ms、欠測でも合法bestmoveを着手。深さ/探索ノード/時間/Skill/Hashを思考結果・棋譜JSONに記録。強さは段階設定であり人間の棋力やEloを保証しない。
- 幻王は通常候補探索深さ4/6/8/10/12、変身結果深さ2/3/4/4/4、Hash16MiB。魔法の評価方法と確率暫定仕様は維持。実際の応答時間は局面依存。最強は現行NNUE無効・単一スレッド構成での最高設定でありエンジンの理論上の最大棋力ではない。
- 最強の実探索ノード・深さ、入門設定での継続対局、対局中強さ変更による状態維持、オフライン初級、両モードの切替を公開CIで検査する。単体モックで評価欠測でも合法最終着手を選択することを追加検査。新CI未確認。棋力の定量比較・iPhone実機は未検証。main、旧自作AI、調整ツール、公開ワークフローは変更しない。

## 2026-12-07 CI整理（現行統合版への集中）
- v0.5.1（b3e200411189c5279bfacd603e62879a80738e8b）の公開CI 47707425871 はbuild/deploy/verify-public全成功、固定ソース再構築47707425870とCPU互換性47707425928も成功。WASM研究47707425976初回は旧primaryアリーナのWebKitオフライン遷移で内部エラー、現行統合版Chromium/WebKitはいずれも成功。失敗ジョブの再実行は成功。ユーザーも公開版の表示を確認。
- ユーザーの不要物整理の指示により、developの旧自作AI学習・ベンチマーク・品質評価・旧WASM研究ワークフロー4本を .github/workflows から docs/archive/workflows へ原文のまま退避（GitHub Actionsの自動/手動実行対象外）。旧CPU評価校正の定義も同所に保存し、cpu-eval.yml は現行の GEN-OH unit tests に置換。現行単体試験にはteacher-client USIパーサ検査が含まれる。
- 現役CIは (1) GEN-OH unit tests（現行ルール・D25確率・CPU選択・USI解析）(2) Fairy-Stockfish source rebuild（固定ソース再構築・両ブラウザ・オフライン等）(3) Publish GEN-OH（既存の公開前ゲート・GPL対応ソース・ハッシュ・公開後実物検証）の3本。独立調整ツールのCIは別運用で維持。旧研究のネイティブ比較/別配布方式/校正の自動試験は停止。公開前・公開後の現行版検査は削減しない。
- D17に従い旧研究のコード・モデル・データ、既存公開URL、独立調整ツールを保存。現行ビルドが旧ファイルの一部（盤面テンプレート、SFEN生成、旧PWA移行検査、旧研究用公開ページ）を参照するため、ソース/公開ページの削除は今回対象外。mainおよびpages.ymlは変更しない。アプリ動作変更なしのためv0.5.1を維持。新CIはコミット時点未確認。
