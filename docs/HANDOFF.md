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
