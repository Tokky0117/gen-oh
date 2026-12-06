"""Generate paired Fairy-Stockfish USI labels, in resumable blocks."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
from itertools import islice
import json
import os
from pathlib import Path
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fairy_eval import position_key

SCORE = re.compile(r"\bdepth (\d+)\b.*?\bscore (cp|mate) ([+-]?\d+)(?!\d)(?! (?:upperbound|lowerbound))")
STATIC = re.compile(r"Final evaluation\s+([+-]?\d+(?:\.\d+)?)\s+\(white side\)")
BLOCK = 250
DEPTH = 4
REFERENCE = 6
HASH_MB = 1


class Teacher:
    def __init__(self, executable):
        self.process = subprocess.Popen(
            [executable], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            text=True, encoding="utf-8", bufsize=1,
        )

    def send(self, *commands):
        self.process.stdin.write("\n".join(commands) + "\n")
        self.process.stdin.flush()

    def until(self, marker):
        lines = []
        for line in self.process.stdout:
            line = line.strip()
            if line.startswith(marker):
                return lines, line
            lines.append(line)
        raise RuntimeError(f"Teacher exited before {marker}: {lines[-10:]}")

    def __enter__(self):
        self.send("usi")
        lines, _ = self.until("usiok")
        if "id name Fairy-Stockfish 14 LB" not in lines:
            self.__exit__()
            raise RuntimeError("Expected Fairy-Stockfish 14 LB")
        self.send("setoption name UCI_Variant value shogi",
                  "setoption name Use NNUE value false",
                  "setoption name Threads value 1",
                  f"setoption name Hash value {HASH_MB}", "isready")
        self.until("readyok")
        return self

    def __exit__(self, *_):
        self.process.terminate()
        self.process.wait(timeout=5)
        self.process.stdin.close()
        self.process.stdout.close()

    def search(self, sfen, depth):
        self.send("usinewgame", "position sfen " + sfen, f"go depth {depth}")
        lines, best = self.until("bestmove ")
        scores = [(int(d), kind, int(value)) for line in lines
                  if (match := SCORE.search(line)) for d, kind, value in [match.groups()]]
        at_depth = [score for score in scores if score[0] == depth]
        if not at_depth:
            if scores and scores[-1][1] == "mate":
                return None, "mate"
            if best in ("bestmove (none)", "bestmove 0000", "bestmove resign", "bestmove win"):
                return None, "no_move"
            raise RuntimeError(f"No exact depth-{depth} score: {sfen}: {lines[-5:]} {best}")
        _, kind, value = at_depth[-1]
        if kind == "mate":
            return None, "mate"
        return value * (1 if sfen.split()[1] == "b" else -1), "cp"

    def label(self, row):
        sfen = row["sfen"]
        self.send("position sfen " + sfen, "d", "eval", "isready")
        lines, _ = self.until("readyok")
        roundtrip = next((line[5:].strip() for line in lines if line.startswith("Sfen:")), None)
        if roundtrip is None or position_key(roundtrip) != position_key(sfen):
            raise RuntimeError(f"SFEN mismatch at {row['id']}: {sfen} vs {roundtrip}")
        output = "\n".join(lines)
        static = STATIC.search(output)
        if row["inCheck"]:
            if "Final evaluation: none (in check)" not in output:
                raise RuntimeError(f"Check mismatch at {row['id']}: {sfen}")
        elif not static:
            raise RuntimeError(f"Static score missing at {row['id']}: {output[-500:]}")
        row["static"] = round(float(static[1]) * 100) if static else None
        row["search"], row["search_status"] = self.search(sfen, DEPTH)
        if row["id"] <= 10_000 and row["validation"] and row["id"] % 4 == 0:
            row["reference"], row["reference_status"] = self.search(sfen, REFERENCE)
        return row


def write_block(task):
    index, raw, executable, output, signature = task
    digest = hashlib.sha256(signature + "".join(raw).encode()).hexdigest()[:24]
    destination = output / f"{index:06d}-{digest}.jsonl"
    if not destination.exists():
        temp = destination.with_suffix(f".{os.getpid()}.tmp")
        try:
            with Teacher(executable) as teacher, temp.open("w") as target:
                for line in raw:
                    row = teacher.label(json.loads(line))
                    target.write(json.dumps(row, separators=(",", ":")) + "\n")
            temp.replace(destination)
        finally:
            temp.unlink(missing_ok=True)
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("engine", type=Path)
    parser.add_argument("positions", type=Path)
    parser.add_argument("cache", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--count", type=int, required=True)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    if args.count < 1 or args.workers < 1:
        parser.error("count and workers must be positive")
    args.cache.mkdir(parents=True, exist_ok=True)
    signature = hashlib.sha256(args.engine.read_bytes() + Path(__file__).read_bytes()).digest()
    temporary = args.output.with_suffix(".tmp")
    with (args.positions.open() as source, temporary.open("wb") as output,
          ProcessPoolExecutor(max_workers=args.workers) as pool):
        def blocks():
            for index, offset in enumerate(range(0, args.count, BLOCK)):
                size = min(BLOCK, args.count - offset)
                raw = list(islice(source, size))
                if len(raw) != size:
                    raise ValueError(f"Position source ended before {args.count}")
                yield index, raw, str(args.engine.resolve()), args.cache, signature

        processed = 0
        tasks = blocks()
        while batch := list(islice(tasks, 2 * args.workers)):
            for block in pool.map(write_block, batch):
                output.write(block.read_bytes())
                processed = min(processed + BLOCK, args.count)
                if processed % 2500 == 0 or processed == args.count:
                    print(f"{processed}/{args.count} labels", flush=True)
    temporary.replace(args.output)


if __name__ == "__main__":
    main()
