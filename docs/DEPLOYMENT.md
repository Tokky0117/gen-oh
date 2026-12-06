# 公開・運用手順

## 現行（D20）
2026-12-06にPublic化をAPIで確認。Cloudflareは中止。GitHub Pages無料運用を復元する。詳細は [運用方針](OPERATING_POLICY.md)。developの旧Pagesワークフローを復元。Pages再設定・再配信成功（47611464098 attempt 2、47611969522）。実機表示未確認。外部エンジン配信は含まない。main未変更。

リポジトリ: Tokky0117/gen-oh。公開GitHub Pagesであり、アクセスをユーザー本人に限定していない。

| 環境 | ブランチ | URL |
|---|---|---|
| 試作 | develop | https://tokky0117.github.io/gen-oh/test/ |
| 本番 | main | https://tokky0117.github.io/gen-oh/ |

GitHub Settings > Pages > Source: GitHub Actions（ユーザーが設定済みと報告）。
各ブランチの .github/workflows/pages.yml は main/develop の両方をcheckoutし、main の scripts/build_pages.py で公開物を生成する。
main に release-ready が存在しない場合、ルートは正式版公開前の案内となる。試作は develop のアプリを test/ に生成。
公開物は index.html、manifest.webmanifest、アイコン、生成Service Worker等。研究ディレクトリは公開物に含まない。
試作のPWA名・アイコン・manifest ID・キャッシュ名・棋譜ファイル名を本番と区別する。
同一オリジンなので保存領域の自動分離は保証されない。永続セーブ実装時は環境別の保存キー・DB名を設計する。

## 通常開発
develop へコミット → Actions の Publish GEN-OH を確認 → 試作URLで検証。
研究ジョブ CPU evaluator compatibility / CPU WASM browser research はそれぞれ関連ファイル変更で実行。Actionsの集計結果をMD/JSONにも残す。
ドキュメントのみの更新でも公開ワークフローが動く可能性があるが、アプリのソースは変更しない。

## 本番反映（未実施）
ユーザーが対象バージョンを明示承認してから、差分・テストを確認しmainへ反映。初回はrelease-readyも必要。
公開ジョブ成功後、両URLの表示・PWA・データ分離を実機検証する。
不具合時は承認済みコミットとの差分を確認し、必要ならmainをrevertして再公開する。force pushや削除を安易に行わない。
ブランチ保護・承認の強制機構は未確認。現在の承認制は開発運用と公開ゲートによる。

## 独立した変身確率調整ツール（2026-12-06）
専用ブランチ [transform-tool](https://github.com/Tokky0117/gen-oh/tree/transform-tool)。公開URL: https://tokky0117.github.io/gen-oh/tools/transform/ 。共通Pagesワークフローでmain/develop/transform-toolを取得し、ツールの確率テスト後に別パスへコピーする。ゲームのindex.htmlと本番公開ゲートは変更しない。試作のCPUレイテンシ計測ページも存在する場合は全公開で維持する。ツールの初期値はHTML修正版と同じ暫定値。盤面の合法性は手動NG指定。実機確認は未実施。

専用ブランチの直接Pagesデプロイは失敗したため、専用ブランチの検証ワークフロー成功を契機に既定ブランチmainのPublish GEN-OHをworkflow_runで起動する。Pages環境の保護設定は変更しない。

追記: ユーザーのPages再設定後、47611464098 attempt 2の配信成功を確認。実機表示未確認。統合試験版は一時領域のみで生成し、配信ワークフローには含めない。

## 2026-12-06 D24 公開ワークフローの競合修正
- ユーザーは、mainのゲーム本体を変更せず、公開ワークフローのみ修正して調整ツール更新による統合版上書きを防ぐ提案に「了解。進めて」と承認。今回の承認は .github/workflows/pages.yml の同期のみ。本番ゲームの反映承認ではない。
- 原因: transform-toolの検証成功47625902523を受け、既定ブランチmainの旧workflow_runが実行され、公開CI 47625916485が旧試作を配信した。直前の統合版修正公開47625501762は成功済み。develop公開47625858036は独立ツール検証で初回失敗したが再実行（attempt 2）は成功。mainは当時 cda6025b8981d0752246ac40400d3706e8e6dbc7 のまま。
- 両ブランチのpages.ymlを同一内容に統一し、main/ develop push・成功したtransform-tool workflow_run・手動実行のすべてで同じ公開処理を使用。rootはmain、testはdevelop、toolsはtransform-toolから生成。D23承認ファイルの欠落・不一致はビルド停止（旧版への暗黙フォールバックを禁止）。Ubuntu 24.04、固定上流再コンパイル、GPLソース同梱、Chromium/WebKit試験、実物ハッシュ照合、ルート・調整ツール保護を維持。
- mainへの変更対象は上記YAML一件のみ。今後公開ワークフローを更新する場合も両ブランチの同期を要する（main変更は別途承認）。今回のCI再公開結果・実機動作は未確認。
