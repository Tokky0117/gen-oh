"""Fit two small, color-symmetric ridge evaluators on the same training positions."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

import numpy as np

from label import DEPTH, HASH_MB, REFERENCE

PIECES = ("P", "L", "N", "S", "G", "B", "R", "K",
          "+P", "+L", "+N", "+S", "+B", "+R")
PIECE_INDEX = {piece: idx for idx, piece in enumerate(PIECES)}
HAND_OFFSET = len(PIECES) * 82
TEMPO = HAND_OFFSET + 7
WIDTH = TEMPO + 1
LABELS = ("static", "search")
RIDGE = 20.0


def feature_vector(sfen):
    board, turn, hands, _ = sfen.split()
    features = np.zeros(WIDTH, dtype=np.float64)
    square = 0
    for before, letter, empty in re.findall(r"(\+?)([a-zA-Z])|([1-9])", board):
        if empty:
            square += int(empty)
            continue
        piece = PIECE_INDEX[before + letter.upper()]
        side = 1 if letter.isupper() else -1
        relative = square if side == 1 else 80 - square
        features[piece] += side
        features[len(PIECES) + piece * 81 + relative] += side
        square += 1
    if square != 81:
        raise ValueError("Expected 81 squares")
    for count, letter in re.findall(r"(\d*)([PLNSGBRplnsgbr])", hands):
        features[HAND_OFFSET + PIECE_INDEX[letter.upper()]] += (
            int(count or 1) * (1 if letter.isupper() else -1)
        )
    features[TEMPO] = 1 if turn == "b" else -1
    return features


def metrics(predictions, target):
    error = predictions - target
    return {
        "n": len(error), "mae_cp": round(float(np.mean(np.abs(error))), 3),
        "rmse_cp": round(float(np.sqrt(np.mean(error ** 2))), 3),
        "sign_agreement": round(float(np.mean(np.sign(predictions) == np.sign(target))), 4),
    }


def rows(file):
    with file.open() as source:
        yield from map(json.loads, source)


def save(path, data):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
    temporary.replace(path)


def train(label_path, model_path, report_path, teacher_path):
    gram = np.eye(WIDTH) * RIDGE
    cross = np.zeros((WIDTH, len(LABELS)))
    batch_x, batch_y = [], []
    counts = Counter()
    games = {"train": set(), "validation": set()}

    def accumulate():
        if batch_x:
            x = np.array(batch_x)
            gram[:] += x.T @ x
            cross[:] += x.T @ np.array(batch_y)
            batch_x.clear()
            batch_y.clear()

    for row in rows(label_path):
        split = "validation" if row["validation"] else "train"
        games[split].add(row["game"])
        counts[split] += 1
        counts[split + "_in_check"] += row["inCheck"]
        counts[split + "_search_" + row["search_status"]] += 1
        if any(row[label] is None for label in LABELS):
            continue
        counts[split + "_paired"] += 1
        if split == "train":
            batch_x.append(feature_vector(row["sfen"]))
            batch_y.append([row[label] for label in LABELS])
            if len(batch_x) == 2048:
                accumulate()
    accumulate()
    if games["train"] & games["validation"] or not counts["train_paired"] or not counts["validation_paired"]:
        raise ValueError("Expected disjoint game splits with paired labels")

    weights = np.linalg.solve(gram, cross).round(6)
    model = {
        "format": 1, "score": "sente_cp", "features": "signed-material-relative-square-hand-tempo",
        "pieces": list(PIECES), "training_positions": counts["train_paired"], "ridge": RIDGE,
        "weights": {label: weights[:, i].tolist() for i, label in enumerate(LABELS)},
    }
    teacher_pairs, differences, reference, reference_predictions, reference_labels = [], [], [], [], []
    predictions = []
    for row in rows(label_path):
        if not row["validation"]:
            continue
        if "reference_status" in row:
            counts["reference_" + row["reference_status"]] += 1
        if any(row[label] is None for label in LABELS):
            continue
        pair = [row[label] for label in LABELS]
        teacher_pairs.append(pair)
        differences.append(pair[1] - pair[0])
        predicted = feature_vector(row["sfen"]) @ weights
        predictions.append(predicted)
        if row.get("reference") is not None:
            reference.append(row["reference"])
            reference_predictions.append(predicted)
            reference_labels.append(pair)

    predictions = np.array(predictions)
    teacher_pairs = np.array(teacher_pairs)
    reference_predictions = np.array(reference_predictions)
    reference_labels = np.array(reference_labels)
    independent = np.array(reference)
    shifts = np.array(differences)
    report = {
        "positions": counts["train"] + counts["validation"], "counts": dict(counts),
        "games": {split: len(group) for split, group in games.items()},
        "teacher": {"version": "Fairy-Stockfish 14 LB classical",
                    "sha256": hashlib.sha256(teacher_path.read_bytes()).hexdigest(),
                    "hash_mb": HASH_MB, "threads": 1,
                    "search_depth": DEPTH, "reference_depth": REFERENCE},
        "paired_validation": {
            "teacher_search_vs_static": metrics(teacher_pairs[:, 1], teacher_pairs[:, 0]),
            "search_minus_static_mean_cp": round(float(np.mean(shifts)), 3),
            "absolute_shift_p90_cp": round(float(np.percentile(np.abs(shifts), 90)), 3),
            "fit_to_own_label": {label: metrics(predictions[:, i], teacher_pairs[:, i])
                                 for i, label in enumerate(LABELS)},
        },
        "comparison_against_depth_6": {
            "teacher_labels": {label: metrics(reference_labels[:, i], independent)
                               for i, label in enumerate(LABELS)},
            "models": {label: metrics(reference_predictions[:, i], independent)
                       for i, label in enumerate(LABELS)},
        },
    }
    save(model_path, model)
    save(report_path, report)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("labels", "model", "report", "engine"):
        parser.add_argument(field, type=Path)
    args = parser.parse_args()
    train(args.labels, args.model, args.report, args.engine)
