"""Record the successful million-position run from GitHub Actions."""
import json
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

report_path = Path("research/results/pretrain-1m.json")
report = json.loads(report_path.read_text())
if report["positions"] != 1_000_000 or report["genoh_search"]["n"] != 128:
    raise ValueError("The one-million-position stage is incomplete")

run_url = f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
report["workflow_run"] = run_url
report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
counts = report["counts"]
direct = report["comparison_against_depth_6"]["models"]
searched = report["genoh_search"]["vs_teacher_depth_6"]


def errors(results, label):
    return " / ".join(f"{results[label][metric]:,.1f}" for metric in ("mae_cp", "rmse_cp"))


log = Path("docs/RESEARCH_LOG.md")
entry = f"""## R06 — 自作AIの事前学習（100万局面）
[GitHub Actions 実行]({run_url})、[モデル](../research/pretrain/models/1m.json)、[実行結果](../research/results/pretrain-1m.json)。
学習 {counts['train']:,} 局面、検証 {counts['validation']:,} 局面。数値ラベルの共通集合は学習 {counts['train_paired']:,}、検証 {counts['validation_paired']:,}。

| 深さ6との比較 | 局面数 | 静的評価系 MAE / RMSE (cp) | 深さ4評価系 MAE / RMSE (cp) |
|---|---:|---:|---:|
| 学習済み評価器の直接評価 | {direct['static']['n']} | {errors(direct, 'static')} | {errors(direct, 'search')} |
| 学習済み評価器を葉に使う幻王の2手探索 | {report['genoh_search']['n']} | {errors(searched, 'static')} | {errors(searched, 'search')} |

深さ6との誤差は通常将棋の教師との比較値。幻王における勝率・iPhone実機性能は未検証。

"""
text = log.read_text()
log.write_text(text.replace("## 以前の研究", entry + "## 以前の研究", 1))

roadmap = Path("docs/ROADMAP.md")
text = roadmap.read_text()
roadmap.write_text(text.replace(
    "100万局面を実行中",
    "100万局面まで学習し、幻王の2手探索で検証",
    1,
).replace(
    "100万局面の事前学習を完了し、固定の検証集合で規模による違いを確認する。",
    "固定の検証集合で学習規模による違いを確認し、幻王の自己対戦で棋力とMP係数を検証する。",
    1,
))

readme = Path("research/pretrain/README.md")
with readme.open("a") as output:
    output.write("- 100万局面の[モデル](models/1m.json)と[実測結果](../results/pretrain-1m.json)\n")

changelog = Path("CHANGELOG.md")
text = changelog.read_text()
day = datetime.now(ZoneInfo("Asia/Tokyo")).date()
header = "## 2026-12-06 — 自作AIの事前学習"
changelog.write_text(text.replace(
    header,
    f"## {day} — 100万局面の事前学習完了\n- 2モデルと幻王の2手探索による比較結果を研究用に保存。\n\n{header}",
    1,
))
