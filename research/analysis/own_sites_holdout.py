"""Does the China-vs-US classifier on our own sites survive holding out whole models and labs?

Usage: python research/analysis/own_sites_holdout.py  (from the repo root)
Data and classifier are the same as lab_country_tests.py: the 198 home pages from our 10 local models (80 Spark +
118 new-lab), 40 measures, logistic regression (C = 0.5, standardized features).
The same classifier is scored three ways, from easiest to strictest:
  site type  hold out one site type; every model is still in the training data, so recognising a model is enough
  model      hold out one model; its lab's other model (if any) is still in training
  lab        hold out one lab; nothing from that lab is in training
Balanced accuracy = mean of the share of Chinese-model pages and the share of US-model pages labelled correctly (50% = guessing).
Also run on the 80 study sites alone (4 models, 3 labs), the set behind the 91% figure in classifier.csv.
Significance for the model and lab hold-outs on all 198 pages is in lab_country_tests.csv (exact tests over labellings).
Writes research/results/tables/new-labs/own_sites_holdout.csv and own_sites_holdout_by_unit.csv.
"""
import csv, json
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

src = open("research/analysis/run_comparisons.py").read()
exec(src[src.index("GROUPS = ["):src.index("def paired_stats")])  # MEASURES, value()
src = open("research/analysis/lab_country_tests.py").read()
exec(src[src.index("LAB = {"):src.index("pages = [")])  # LAB, CHINA: one definition for both scripts

study = [p for p in json.load(open("research/results/study/pages.json")) if p["set"] == "spark"]
pages = study + json.load(open("research/results/new-labs/pages.json"))
KEYS = [k for k, _, _ in MEASURES]
OUT = "research/results/tables/new-labs/"
summary, by_unit = [], []


def run(name, rows):
    home = [p for p in rows if p["is_home"] and p["model"] in LAB]
    X = np.array([[value(p, k) for k in KEYS] for p in home], float)
    X[:, np.all(np.isnan(X), 0)] = 0
    models = np.array([p["model"] for p in home]); labs = np.array([LAB[m] for m in models])
    types = np.array([p["type"] for p in home]); y = np.array([lab in CHINA for lab in labs]).astype(int)
    for held_out, groups in (("site type", types), ("model", models), ("lab", labs)):
        pred = np.empty(len(y), int)
        for g in np.unique(groups):
            te = groups == g
            imp = SimpleImputer().fit(X[~te]); sc = StandardScaler().fit(imp.transform(X[~te]))
            z = lambda m: np.nan_to_num(sc.transform(imp.transform(X[m])))
            if len(set(y[~te])) < 2:  # nothing of the other country left to train on
                pred[te] = -1; continue
            pred[te] = LogisticRegression(C=0.5, max_iter=5000).fit(z(~te), y[~te]).predict(z(te))
            if held_out != "site type":
                by_unit.append(dict(sites_used=name, held_out=held_out, unit=g, origin="China" if y[te][0] else "US",
                                    pages=int(te.sum()), correct=round(float((pred[te] == y[te]).mean()), 4)))
        scored = pred >= 0
        china = float((pred[scored & (y == 1)] == 1).mean()) if (scored & (y == 1)).any() else float("nan")
        us = float((pred[scored & (y == 0)] == 0).mean()) if (scored & (y == 0)).any() else float("nan")
        summary.append(dict(sites_used=name, held_out=held_out, pages=len(y), models=len(set(models)), labs=len(set(labs)),
                            chinese_labs=len(set(labs[y == 1])), pages_scored=int(scored.sum()),
                            balanced_accuracy=round((china + us) / 2, 4), chinese_pages_correct=round(china, 4), us_pages_correct=round(us, 4)))
        print(f"{name:22} hold out {held_out:9}  balanced {(china + us) / 2:.3f}   Chinese pages right {china:.2f}   US pages right {us:.2f}   scored {int(scored.sum())}/{len(y)}")


run("All 198 home pages", pages)
run("Study sites only (80)", study)
print()
for r in by_unit:
    print(f"{r['sites_used']:22} {r['held_out']:6} {r['unit']:24} {r['origin']:6} {r['correct']:.0%} of {r['pages']}")
for fname, data in (("own_sites_holdout.csv", summary), ("own_sites_holdout_by_unit.csv", by_unit)):
    with open(OUT + fname, "w", newline="") as f:
        w = csv.DictWriter(f, list(data[0]), lineterminator="\n"); w.writeheader(); w.writerows(data)
print("wrote", OUT + "own_sites_holdout.csv and own_sites_holdout_by_unit.csv")
