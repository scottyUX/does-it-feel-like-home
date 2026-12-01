"""Write data/own-sites-index.json, the list of our own generated sites the /arena/ours pages read.

Usage: python scripts/build-own-sites-index.py  (from the repo root)
Reads all-sites/index.csv and keeps every row that is not an Arena site (study, new-labs-round1, new-labs-round2).
all-sites/index.csv itself was put together when the sites were copied into all-sites/ on 2026-11-23; see
all-sites/README.md for where each collection's originals are.
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
rows = [row for row in csv.DictReader((ROOT / "all-sites/index.csv").open(encoding="utf-8")) if not row["collection"].startswith("arena")]
(ROOT / "data/own-sites-index.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"{len(rows)} sites written to data/own-sites-index.json")
