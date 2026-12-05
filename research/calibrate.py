"""Research-only calibration; matching legacy scale is not a strength test."""
import json, re, subprocess, sys, time, statistics
from pathlib import Path
from fairy_eval import position_key, evaluate

def batch(executable, positions):
    start=time.perf_counter()
    commands=["usi","setoption name Use NNUE value false",
              "setoption name Threads value 1","setoption name Hash value 16","isready"]
    for p in positions:
        commands.extend(["position sfen "+p["sfen"],"d","eval","isready"])
    commands.append("quit")
    out=subprocess.run([str(Path(executable).resolve())],input="\n".join(commands)+"\n",
        text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=90,check=True).stdout
    chunks=re.split(r"(?m)^readyok\s*$",out)
    if "usiok" not in chunks[0] or len(chunks)!=len(positions)+2:
        raise RuntimeError("Unexpected batch handshake or position count")
    rows=[]
    for p,chunk in zip(positions,chunks[1:-1]):
        m=re.search(r"^Sfen:\s*(.+)$",chunk,re.M)
        if not m or position_key(m.group(1).strip())!=position_key(p["sfen"]):
            raise RuntimeError("Round-trip mismatch: "+p["name"])
        m=re.search(r"Final evaluation\s+([+-]?\d+(?:\.\d+)?)\s+\(white side\)",chunk)
        if p["inCheck"]:
            if "Final evaluation: none (in check)" not in chunk:
                raise RuntimeError("Check mismatch: "+p["name"])
            score=None
        elif not m:
            raise RuntimeError("Evaluation missing: "+p["name"])
        else:
            score=round(float(m.group(1))*100)
        rows.append(dict(p,external=score))
    return rows,(time.perf_counter()-start)*1000

def stats(rows,scale):
    selected=[r for r in rows if r["external"] is not None]
    if not selected: raise RuntimeError("No numerical scores")
    errors=[scale*r["external"]-r["baseline"] for r in selected]
    return {"n":len(selected),"mae":round(statistics.mean(map(abs,errors)),2),
            "rmse":round((statistics.mean(e*e for e in errors))**.5,2),
            "sign_agreement":round(sum((r["external"]>0)-(r["external"]<0)==(r["baseline"]>0)-(r["baseline"]<0) for r in selected)/len(selected),4)}

def main():
    exe,src,out=sys.argv[1:]
    positions=json.loads(Path(src).read_text())
    rows,ms=batch(exe,positions)
    train=[r for r in rows if r["split"]=="calibration"]
    valid=[r for r in rows if r["split"]=="validation"]
    train_values=[r for r in train if r["external"] is not None]
    scale=sum(r["external"]*r["baseline"] for r in train_values)/sum(r["external"]**2 for r in train_values)
    if not scale>0: raise RuntimeError("Unexpected scale sign")
    pairs={}
    for r in rows:
        pairs.setdefault((r["game"],r["step"]),{})[r["variant"]]=r
    symmetry=[abs(p["original"]["external"]+p["mirror"]["external"]) for p in pairs.values()
              if p["original"]["external"] is not None and p["mirror"]["external"] is not None]
    sample=[r for r in rows if r["external"] is not None][:8]
    fresh=[evaluate(exe,r["sfen"],False) for r in sample]
    if any(a["score"]!=b["external"] for a,b in zip(fresh,sample)):
        raise RuntimeError("Fresh/batch scores differ")
    report={"positions":len(rows),"checked":sum(r["inCheck"] for r in rows),
            "scale":round(scale,6),"train_raw":stats(train,1),"train_scaled":stats(train,scale),
            "validation_raw":stats(valid,1),"validation_scaled":stats(valid,scale),
            "mirror_pairs":len(symmetry),"mirror_mae":round(statistics.mean(symmetry),2),
            "mirror_max":max(symmetry),"batch_total_ms":round(ms,2),
            "batch_ms_per_position":round(ms/len(rows),4),
            "fresh_mean_ms":round(statistics.mean(r["ms"] for r in fresh),2),
            "fresh_batch_match":len(sample),"rows":rows}
    Path(out).write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({k:v for k,v in report.items() if k!="rows"},ensure_ascii=False,indent=2))

if __name__=="__main__":
    main()
