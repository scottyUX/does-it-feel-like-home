"""Do models differ in the automated accessibility of the home pages they generate?

Usage: python research/analysis/accessibility.py  (from the repo root)
Reads the axe-core results written by research/measures/measure_accessibility.py (our own sites) and, if present,
research/results/tables/arena_accessibility_sites.csv (Arena sites, written by export_arena_accessibility.py).
Our sites: the same 198 home pages from 10 local models as the other analyses (80 Spark + 118 new-lab).

Per page:
  wcag_rules_failed      distinct WCAG A/AA rules with at least one failing element
  wcag_elements_failed   failing elements summed over those rules
  serious_rules_failed   WCAG rules failed whose impact axe rates serious or critical
  best_practice_failed   axe best-practice rules failed (not WCAG requirements)
  unsure_rules           WCAG rules axe could not decide (for example text over an image)
Tests, unit = the model (mean over its home pages), as in country_signals_exploratory.py:
  China vs US: exact two-sided permutation over the 210 ways to call 4 of the 10 models Chinese.
  Prompt language: Chinese-prompt page minus English-prompt page of the same model and site type; exact sign-flip
  over the 10 models (1,024 assignments), two-sided.
The models-differ test is the one place where the page is the unit: model labels are shuffled across the 198 pages
(20,000 draws, seed 2026) and the spread of the model means is compared; "difference" there is highest minus lowest model mean.
Writes research/results/tables/accessibility_models.csv, accessibility_rules.csv and accessibility_tests.csv.
Automated checks cover only part of accessibility; a page with no failures is not thereby accessible.
"""
import csv, itertools, json, os
import numpy as np

src = open("research/analysis/lab_country_tests.py").read()
exec(src[src.index("LAB = {"):src.index("pages = [")])  # LAB, CHINA: one definition for every script
T = "research/results/tables/"
METRICS = [("wcag_rules_failed", "WCAG rules failed"), ("wcag_elements_failed", "Elements failing a WCAG rule"),
           ("serious_rules_failed", "Serious or critical WCAG rules failed"), ("best_practice_failed", "Best-practice rules failed"),
           ("unsure_rules", "WCAG rules axe could not decide")]


def summarise(row):
    v, unsure = row["violations"], row["incomplete"]
    wcag = [r for r in v if r["wcag"]]
    return {"wcag_rules_failed": len(wcag), "wcag_elements_failed": sum(r["nodes"] for r in wcag),
            "serious_rules_failed": sum(r["impact"] in ("serious", "critical") for r in wcag),
            "best_practice_failed": sum(not r["wcag"] for r in v), "unsure_rules": sum(r["wcag"] for r in unsure),
            "failed": {r["id"]: r for r in v}}


rows = [r for r in json.load(open("research/results/study/accessibility.json")) if r["set"] == "spark"]
rows += json.load(open("research/results/new-labs/accessibility.json"))
home = [r for r in rows if r["is_home"] and r["model"] in LAB]
errors = [r for r in home if "error" in r]
home = [{**r, **summarise(r)} for r in home if "error" not in r]
MODELS = [m for m in LAB if any(r["model"] == m for r in home)]
is_cn = np.array([LAB[m] in CHINA for m in MODELS])
print(f"{len(home)} home pages from {len(MODELS)} models ({len(errors)} could not be checked); axe-core {home[0]['axe_version']}")

# Per model
model_rows = []
for m in MODELS:
    mine = [r for r in home if r["model"] == m]
    model_rows.append({"model": m, "lab": LAB[m], "origin": "China" if LAB[m] in CHINA else "US", "home_pages": len(mine),
                       **{k: round(float(np.mean([r[k] for r in mine])), 3) for k, _ in METRICS},
                       "pages_with_no_wcag_failure": round(float(np.mean([r["wcag_rules_failed"] == 0 for r in mine])), 3)})
    print(f"{m:26} {model_rows[-1]['origin']:6} WCAG rules failed {model_rows[-1]['wcag_rules_failed']:.2f}  elements {model_rows[-1]['wcag_elements_failed']:.1f}  clean pages {model_rows[-1]['pages_with_no_wcag_failure']:.0%}")


def exact_origin(values):
    """Two-sided exact permutation p for Chinese minus US model means."""
    values = np.array(values, float); k = int(is_cn.sum())
    observed = values[is_cn].mean() - values[~is_cn].mean()
    null = [values[list(c)].mean() - np.delete(values, list(c)).mean() for c in itertools.combinations(range(len(values)), k)]
    return observed, float(np.mean(np.abs(null) >= abs(observed) - 1e-12))


def exact_sign(diffs):
    """Two-sided exact sign-flip p for the mean of per-model differences."""
    diffs = np.array(diffs, float); observed = diffs.mean()
    null = [(diffs * np.array(s)).mean() for s in itertools.product((1, -1), repeat=len(diffs))]
    return observed, float(np.mean(np.abs(null) >= abs(observed) - 1e-12))


def between_models(values, labels, draws=20000):
    """Permutation p for 'the models differ': spread of the model means against the same spread with pages reassigned at random."""
    values = np.array(values, float); labels = np.array(labels); rng = np.random.default_rng(2026)
    spread = lambda lab: float(sum((lab == m).sum() * (values[lab == m].mean() - values.mean()) ** 2 for m in MODELS))
    observed = spread(labels)
    return observed, float((sum(spread(rng.permutation(labels)) >= observed - 1e-12 for _ in range(draws)) + 1) / (draws + 1))


tests = []
for key, label in [("wcag_rules_failed", "WCAG rules failed"), ("wcag_elements_failed", "Elements failing a WCAG rule"), ("clean", "Share of pages with no WCAG failure")]:
    values = [float(r["wcag_rules_failed"] == 0) if key == "clean" else r[key] for r in home]
    means = [float(np.mean([v for v, r in zip(values, home) if r["model"] == m])) for m in MODELS]
    _, p = between_models(values, [r["model"] for r in home])
    tests.append({"question": "Do the 10 models differ", "measure": label, "chinese_models": "", "us_models": "",
                  "difference": round(max(means) - min(means), 3), "p": round(p, 4), "units": len(home)})
for key, label in METRICS + [("pages_with_no_wcag_failure", "Share of pages with no WCAG failure")]:
    per_model = [next(r for r in model_rows if r["model"] == m)[key] for m in MODELS]
    diff, p = exact_origin(per_model)
    tests.append({"question": "China vs US models", "measure": label, "chinese_models": round(float(np.mean(np.array(per_model)[is_cn])), 3),
                  "us_models": round(float(np.mean(np.array(per_model)[~is_cn])), 3), "difference": round(diff, 3), "p": round(p, 4), "units": len(MODELS)})
for key, label in METRICS:
    diffs = []
    for m in MODELS:
        by = {(r["type"], r["prompt"]): r[key] for r in home if r["model"] == m}
        pairs = [by[(t, "zh")] - by[(t, "en")] for t in sorted({t for t, _ in by}) if (t, "zh") in by and (t, "en") in by]
        if pairs:
            diffs.append(float(np.mean(pairs)))
    diff, p = exact_sign(diffs)
    tests.append({"question": "Chinese vs English prompt (same model and site type)", "measure": label, "chinese_models": "", "us_models": "",
                  "difference": round(diff, 3), "p": round(p, 4), "units": len(diffs)})
print()
for t in tests:
    print(f"{t['question'][:34]:34} {t['measure'][:38]:38} diff {t['difference']:+.3f}  p={t['p']:.3f}")

# Per rule: share of home pages failing it, by origin
rule_rows = []
for rule in sorted({i for r in home for i in r["failed"]}):
    info = next(r["failed"][rule] for r in home if rule in r["failed"])
    share = lambda group: round(float(np.mean([rule in r["failed"] for r in group])), 3)
    cn = [r for r in home if LAB[r["model"]] in CHINA]; us = [r for r in home if LAB[r["model"]] not in CHINA]
    rule_rows.append({"rule": rule, "kind": "WCAG" if info["wcag"] else "best practice", "impact": info["impact"], "all_pages": share(home),
                      "china_model_pages": share(cn), "us_model_pages": share(us),
                      "models_with_any": sum(any(rule in r["failed"] for r in home if r["model"] == m) for m in MODELS)})
rule_rows.sort(key=lambda r: (r["kind"] != "WCAG", -r["all_pages"]))
print()
for r in rule_rows[:14]:
    print(f"{r['rule']:32} {r['kind']:13} {r['impact'] or '':9} all {r['all_pages']:.0%}  China {r['china_model_pages']:.0%}  US {r['us_model_pages']:.0%}  models {r['models_with_any']}/{len(MODELS)}")

for name, data in (("accessibility_models.csv", model_rows), ("accessibility_rules.csv", rule_rows), ("accessibility_tests.csv", tests)):
    with open(os.path.join(T, name), "w", newline="") as f:
        w = csv.DictWriter(f, list(data[0]), lineterminator="\n"); w.writeheader(); w.writerows(data)
print("\nwrote", T + "accessibility_{models,rules,tests}.csv")
