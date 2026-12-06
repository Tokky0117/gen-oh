# 幻王の運用・ライセンス方針（D18・D19）
2026-12-06、ユーザー確定指示。GitHub APIでリポジトリvisibility=privateを確認。

- GitHub FreeのPrivateリポジトリで管理する。
- アプリは本人限定の非公開利用。Cloudflare無料枠を利用し、第三者へ配布しない。アクセス制限未検証の配信先へ実コードを配置しない。
- Fairy-Stockfishを正式採用。独立した通常将棋アプリではなく、幻王の開発環境で対戦形式を選択する。通常将棋はそのまま使用、幻王ルールは基本エンジンとして使用し、MP・魔法・確率は別の戦略処理で扱う。
- GPLv3ライセンスファイルを同梱し、既存著作権表示を維持する。バージョン・改造履歴・ビルド手順を記録し、アプリ内にオープンソースライセンス表示を設ける。
- NNUEのライセンス情報も管理する。初期はNNUE無効、ネットワーク未同梱。個別のネットワークの利用・配布条件を確認してから追加する。
- 個人利用中は独自ソース非公開。一般公開・商用化時はGPLv3適用範囲を確認し、対応するソースを提供する。本人限定の非配布を前提とし、第三者への提供・公開の事実があれば再確認する。
- 自作将棋思考エンジンの開発停止を維持する。過去コード・モデル・研究履歴は保存。main反映は別途承認。

## 配信環境案（実設定前）
Cloudflare Workers Static Assets + Cloudflare Accessを候補とする。2026-12-06に公式資料を確認: https://developers.cloudflare.com/workers/configuration/cloudflare-access/ および https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ 。無料のworkers.devを使用し、対象Workerの全経路・プレビューを本人のメールアドレスのみに制限する。従来Pages案はプレビュー保護のみでは本番pages.devが公開されるため、保護漏れ防止のためWorkers案を優先する（実装上の暫定選択）。Zero Trust無料枠、設定・ログイン後のCOOP/COEP、iPhoneの起動、キャッシュ保存・失効時の扱いは実検証が必要。

最初は無機密の空ページでAccessを設定し、未ログイン・別ユーザー・全資産URL・プレビューのアクセス拒否を確認する。確認前に幻王やエンジンをデプロイしない。個人認証情報・トークンはチャットやGitに記録しない。Cloudflareアカウント接続・配信先作成は未実施。旧GitHub PagesはPrivate化後の利用先としない。公開時の既存コピーが消える保証はない。
