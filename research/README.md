# 幻王 CPU研究 — 外部評価器の適合性検証

候補: [Fairy-Stockfish 14](https://github.com/fairy-stockfish/Fairy-Stockfish/tree/fairy_sf_14) (GPLv3, largeboard, classical).
変則将棋に対応しているため最初の候補とする。やねうら王も比較候補。正式採用は未決定。
外部エンジンは研究時にのみ取得し、PWAへは配布しない。

- fixtures.cjs: 実際の試作版 index.html のルールを読み出して SFEN を生成する。
- fairy_eval.py: USI 経由で静的評価を取得し、盤面・手番・持ち駒の往復一致と飛車/歩の評価順序を検証。
- 王手中は未評価(None)として扱う。勝敗・合法手は幻王側が管理する。
- GitHub Actions の CPU evaluator compatibility からレポートを取得できる。

ローカル実行 (Node.js、Python 3、上流の Linux 実行ファイルが必要):
```sh
node research/fixtures.cjs fixtures.json
python3 research/fairy_eval.py /path/to/fairy-stockfish fixtures.json eval-report.json
```

検証範囲: 初期局面・合法な変身分岐・通常枚数超過・成駒/持ち駒・王手中。
このテストは評価器の安全な利用の入口であり、全特殊局面の適合や棋力を保証しない。
測定時間はプロセス起動込みであり、iPhone上のWASM速度ではない。
次段階: 評価尺度の校正、持続プロセスでの性能評価、特殊局面の検証拡大、単一スレッドWASM化とライセンス対応。

[事前学習](pretrain/README.md)では静的評価と探索後評価を教師にして自作評価器を学習し、幻王側の2手探索で検証する。
