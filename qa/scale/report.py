import json, math, sys
from pathlib import Path
seed,writes,reads=map(int,sys.argv[1:])
def stats(prefix,expected):
    data=[]
    for p in Path("results/logs").glob(prefix+".*"):
        for line in p.read_text().splitlines():
            parts=line.split()
            if len(parts)<3 or not parts[2].isdigit():
                raise RuntimeError("Unexpected transaction log format")
            data.append(int(parts[2])/1000)
    if len(data)!=expected:
        raise RuntimeError(f"{prefix}: expected {expected} transactions, got {len(data)}")
    data.sort()
    return {"transactions":len(data),"p50_ms":round(data[math.ceil(.5*len(data))-1],3),
            "p95_ms":round(data[math.ceil(.95*len(data))-1],3),
            "p99_ms":round(data[math.ceil(.99*len(data))-1],3),"max_ms":round(data[-1],3)}
result={"seed_published":seed,"seed_extra_drafts_archived":seed//5,
        "read":stats("read",reads),"write":stats("write",writes),
        "verified_created":int(Path("results/created.txt").read_text()),
        "listing_table_and_indexes_bytes":int(Path("results/listing_bytes.txt").read_text()),
        "scope":"synthetic SQL-only; no production API, storage bytes, auth or notification tests"}
print(json.dumps(result,ensure_ascii=False))
