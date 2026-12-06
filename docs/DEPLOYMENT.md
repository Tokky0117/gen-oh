# 公開・運用手順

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
