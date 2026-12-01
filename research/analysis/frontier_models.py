"""Do the findings on our local models hold for hosted frontier models from more labs?

Usage: python research/analysis/frontier_models.py  (from the repo root)
Data: research/results/frontier/pages.json, the home pages of the sites generated through OpenRouter on 2026-12-01
(six hosted models from six labs, three in China and three in the US; same ten briefs in Chinese and English), plus the
198 local-model home pages used elsewhere (80 Spark + 118 new-lab). Same 40 measures and the same classifier as
lab_country_tests.py (logistic regression, C = 0.5, standardized features).
  1. Frontier sites alone: which of the six models (held-out site types); China vs US with a site type held out and
     with a lab held out. Each frontier lab has one model, so holding out a lab and holding out a model are the same.
     Exact permutation over the 20 ways to call 3 of the 6 labs Chinese (smallest possible p = 0.05).
  2. Local and frontier together: China vs US with a lab held out, labs pooled across both sets (9 labs, 4 in China).
     Exact permutation over the 126 ways to call 4 of the 9 labs Chinese.
  3. Transfer: train on the local-model pages and test on the frontier pages, and the reverse.
  4. The five exploratory country signals on the frontier models (model-level means, exact permutation over 20 labellings).
The two sets differ in more than the models: the frontier sites come from a later version of the generation pipeline
(different instructions, images stored with the site), so set and model quality are confounded with anything in 2 and 3.
Writes research/results/tables/frontier/*.csv.
"""
import csv, itertools, json, os
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

src = open("research/analysis/run_comparisons.py").read()
exec(src[src.index("GROUPS = ["):src.index("def paired_stats")])  # MEASURES, value()
src = open("research/analysis/lab_country_tests.py").read()
exec(src[src.index("LAB = {"):src.index("pages = [")])  # LAB, CHINA for the local models
FRONTIER_LAB = {"qwen/qwen4-max": "Alibaba", "moonshotai/kimi-k3.1-pro": "Moonshot", "deepseek/deepseek-v4.1-flash-1017": "DeepSeek",
                "openai/gpt-6.2-sol": "OpenAI", "anthropic/claude-opus-5": "Anthropic", "google/gemini-4-argon": "Google"}
CHINA_LABS = set(CHINA) | {"Moonshot", "DeepSeek"}
SIGNALS = ["visible_elements_first_screen", "footer_links", "visible_links", "page_screens", "price_in_yuan"]
OUT = "research/results/tables/frontier/"
os.makedirs(OUT, exist_ok=True)
KEYS = [k for k, _, _ in MEASURES]; LABEL = {k: l for k, l, _ in MEASURES}

local = [p for p in json.load(open("research/results/study/pages.json")) if p["set"] == "spark"] + json.load(open("research/results/new-labs/pages.json"))
local = [{**p, "lab": LAB[p["model"]], "group": "local"} for p in local if p["is_home"] and p["model"] in LAB]
frontier = [{**p, "lab": FRONTIER_LAB[p["model"]], "group": "frontier"} for p in json.load(open("research/results/frontier/pages.json"))
            if p["is_home"] and p["model"] in FRONTIER_LAB]


class Data:
    def __init__(self, pages):
        self.pages = pages
        self.X = np.array([[value(p, k) for k in KEYS] for p in pages], float)
        self.X[:, np.all(np.isnan(self.X), 0)] = 0
        self.model = np.array([p["model"] for p in pages]); self.lab = np.array([p["lab"] for p in pages])
        self.type = np.array([p["type"] for p in pages]); self.y = np.array([l in CHINA_LABS for l in self.lab]).astype(int)


def fit(Xtr, ytr):
    imp = SimpleImputer().fit(Xtr); sc = StandardScaler().fit(imp.transform(Xtr))
    clf = LogisticRegression(C=0.5, max_iter=5000).fit(np.nan_to_num(sc.transform(imp.transform(Xtr))), ytr)
    return lambda X: clf.predict(np.nan_to_num(sc.transform(imp.transform(X))))


def held_out(d, groups, y):
    pred = np.empty(len(y), dtype=y.dtype)
    for g in np.unique(groups):
        te = groups == g; pred[te] = fit(d.X[~te], y[~te])(d.X[te])
    return pred


def balanced(pred, y):
    return float(np.mean([(pred[y == c] == c).mean() for c in np.unique(y)]))


def lab_holdout_exact(d):
    labs = sorted(set(d.lab)); k = sum(l in CHINA_LABS for l in labs)
    def score(chinese):
        y = np.array([l in chinese for l in d.lab]).astype(int)
        return balanced(held_out(d, d.lab, y), y)
    observed = score(CHINA_LABS)
    null = [score(set(c)) for c in itertools.combinations(labs, k)]
    return observed, float(np.mean(np.array(null) >= observed - 1e-12)), len(null), float(np.mean(null))


tests, by_unit = [], []
F, L, B = Data(frontier), Data(local), Data(local + frontier)
print(f"{len(frontier)} frontier home pages: " + ", ".join(f"{m.split('/')[1]} {int((F.model == m).sum())}" for m in FRONTIER_LAB))

# 1. Frontier alone
pred = held_out(F, F.type, F.model); acc = float((pred == F.model).mean())
tests.append(dict(sites="Frontier (99)", test="Which of 6 models (site type held out)", result=round(acc, 4), chance=round(1 / 6, 4), p="", detail="; ".join(f"{m.split('/')[1]} {(pred[F.model == m] == m).mean():.0%}" for m in FRONTIER_LAB)))
pred = held_out(F, F.type, F.y)
tests.append(dict(sites="Frontier (99)", test="China vs US (site type held out)", result=round(balanced(pred, F.y), 4), chance=0.5, p="", detail="every model still in training"))
obs, p, n, mean = lab_holdout_exact(F)
pred = held_out(F, F.lab, F.y)
tests.append(dict(sites="Frontier (99)", test="China vs US (lab held out)", result=round(obs, 4), chance=0.5, p=round(p, 4), detail=f"exact over {n} labellings; mean of labellings {mean:.2f}"))
for lab in sorted(set(F.lab)):
    by_unit.append(dict(sites="Frontier (99)", lab=lab, origin="China" if lab in CHINA_LABS else "US", pages=int((F.lab == lab).sum()), correct=round(float((pred[F.lab == lab] == F.y[F.lab == lab]).mean()), 4)))

# 2. Local and frontier together
pred = held_out(B, B.type, B.model); 
tests.append(dict(sites="Local + frontier (297)", test="Which of 16 models (site type held out)", result=round(float((pred == B.model).mean()), 4), chance=round(1 / 16, 4), p="", detail=""))
obs, p, n, mean = lab_holdout_exact(B)
pred = held_out(B, B.lab, B.y)
tests.append(dict(sites="Local + frontier (297)", test="China vs US (lab held out)", result=round(obs, 4), chance=0.5, p=round(p, 4), detail=f"exact over {n} labellings; mean of labellings {mean:.2f}"))
for lab in sorted(set(B.lab)):
    by_unit.append(dict(sites="Local + frontier (297)", lab=lab, origin="China" if lab in CHINA_LABS else "US", pages=int((B.lab == lab).sum()), correct=round(float((pred[B.lab == lab] == B.y[B.lab == lab]).mean()), 4)))

# 3. Transfer between the two sets
for name, tr, te in (("Train local, test frontier", L, F), ("Train frontier, test local", F, L)):
    pred = fit(tr.X, tr.y)(te.X)
    tests.append(dict(sites=name, test="China vs US", result=round(balanced(pred, te.y), 4), chance=0.5, p="",
                      detail="; ".join(f"{m.split('/')[1]} {(pred[te.model == m] == te.y[te.model == m]).mean():.0%}" for m in dict.fromkeys(te.model))))
for t in tests:
    print(f"{t['sites']:28} {t['test']:42} {t['result']:.3f} (chance {t['chance']:.3f}) {('p=' + str(t['p'])) if t['p'] != '' else '':10} {t['detail'][:150]}")
print()
for r in by_unit:
    print(f"{r['sites']:24} {r['lab']:10} {r['origin']:6} {r['correct']:.0%} of {r['pages']}")

# 4. The five signals on the frontier models
models = list(FRONTIER_LAB); cn = np.array([FRONTIER_LAB[m] in CHINA_LABS for m in models])
signal_rows, profile = [], []
for k in SIGNALS:
    means = np.array([np.nanmean([value(p, k) for p in frontier if p["model"] == m]) for m in models])
    observed = means[cn].mean() - means[~cn].mean()
    null = [means[list(c)].mean() - np.delete(means, list(c)).mean() for c in itertools.combinations(range(len(models)), int(cn.sum()))]
    signal_rows.append(dict(signal=LABEL[k], chinese_models=round(float(means[cn].mean()), 3), us_models=round(float(means[~cn].mean()), 3),
                            difference=round(float(observed), 3), model_pairs_chinese_higher=f"{int(sum(c > u for c in means[cn] for u in means[~cn]))}/9",
                            p_one_sided_chinese_higher=round(float(np.mean(np.array(null) >= observed - 1e-12)), 3)))
print()
for r in signal_rows:
    print(f"{r['signal'][:34]:34} China {r['chinese_models']:8} US {r['us_models']:8} pairs {r['model_pairs_chinese_higher']}  p={r['p_one_sided_chinese_higher']}")
for m in models:
    mine = [p for p in frontier if p["model"] == m]
    profile.append({"model": m, "lab": FRONTIER_LAB[m], "origin": "China" if FRONTIER_LAB[m] in CHINA_LABS else "US", "home_pages": len(mine),
                    **{k: round(float(np.nanmean([value(p, k) for p in mine])), 3) for k in SIGNALS + ["visible_text_chars", "text_blocks", "images", "icp_record", "wechat", "customer_service"]}})
for name, data in (("tests.csv", tests), ("lab_holdout_by_lab.csv", by_unit), ("five_signals.csv", signal_rows), ("model_profiles.csv", profile)):
    with open(OUT + name, "w", newline="") as f:
        w = csv.DictWriter(f, list(data[0]), lineterminator="\n"); w.writeheader(); w.writerows(data)
print("\nwrote", OUT)
