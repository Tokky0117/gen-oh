"""Research-only Fairy-Stockfish adapter. Never use for legal moves or game result."""
import json
import re
import subprocess
import sys
import time
from pathlib import Path

def hand_counts(hand):
    if hand == "-":
        return {}
    counts = {}
    for count, piece in re.findall(r"(\d*)([PLNSGBRplnsgbr])", hand):
        counts[piece] = counts.get(piece, 0) + int(count or 1)
    return counts

def position_key(sfen):
    board, turn, hand, _ = sfen.split()
    return board, turn, hand_counts(hand)

def evaluate(executable, sfen, in_check):
    """Return static centipawn-like score from sente perspective; None in check.
    Do not substitute mate scores or a normal-shogi move search for this value.
    Each process is isolated so malformed positions cannot poison another test.
    """
    if "\n" in sfen or "\r" in sfen:
        raise ValueError("Invalid SFEN")
    commands = "\n".join(["usi", "setoption name Use NNUE value false",
        "setoption name Threads value 1", "setoption name Hash value 16",
        "isready", "position sfen " + sfen, "d", "eval", "quit", ""])
    started = time.perf_counter()
    run = subprocess.run([str(Path(executable).resolve())], input=commands, text=True,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=15, check=True)
    output = run.stdout
    if "usiok" not in output or "readyok" not in output:
        raise RuntimeError("USI handshake failed: " + output[-1000:])
    match = re.search(r"^Sfen:\s*(.+)$", output, re.M)
    if not match or position_key(match.group(1).strip()) != position_key(sfen):
        raise RuntimeError("SFEN round-trip mismatch: " + output[-1800:])
    if "Final evaluation: none (in check)" in output:
        if not in_check:
            raise RuntimeError("Unexpected check")
        value = None
    else:
        match = re.search(r"Final evaluation\s+([+-]?\d+(?:\.\d+)?)\s+\(white side\)", output)
        if not match or in_check:
            raise RuntimeError("Invalid evaluation: " + output[-1800:])
        value = round(float(match.group(1)) * 100)
    return {"score": value, "ms": round((time.perf_counter()-started)*1000,2)}

def main():
    executable, fixture_path, output_path = sys.argv[1:]
    results = []
    for fixture in json.loads(Path(fixture_path).read_text()):
        row = dict(fixture)
        try:
            row.update(evaluate(executable, fixture["sfen"], fixture["inCheck"]))
            row["status"] = "pass"
        except Exception as error:
            row.update(status="fail", error=str(error))
        results.append(row)
        print(row["name"], row["status"], row.get("score"), row.get("error",""), flush=True)
    by_name = {r["name"]:r for r in results}
    rook,pawn = by_name["rook"].get("score"),by_name["pawn"].get("score")
    direction_ok = rook is not None and pawn is not None and rook > pawn
    report = {"engine":"Fairy-Stockfish 14 (largeboard, classical)",
              "score_direction":"sente positive","rook_over_pawn":direction_ok,
              "passed":sum(r["status"]=="pass" for r in results),
              "total":len(results),"positions":results}
    Path(output_path).write_text(json.dumps(report,indent=2)+"\n")
    print(report["passed"],"/",report["total"],"passed; rook > pawn:",direction_ok)
    return 0 if report["passed"]==report["total"] and direction_ok else 1

if __name__ == "__main__":
    sys.exit(main())
