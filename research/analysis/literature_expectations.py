"""Do AI-generated sites show the design differences the literature describes between Chinese and Western websites?

Usage: python research/analysis/literature_expectations.py  (from the repo root)
Seven properties with a documented direction (Li, Karreman and de Jong 2022; Alexander, Thompson and Murray 2017), the
same list as src/lib/arena/research-expectations.ts, compared between China-developed and US-developed models in:
  local     198 home pages from our 10 small local models (research/results/study + new-labs pages.json)
  frontier  home pages from current hosted models generated 2026-12-01 (research/results/frontier/pages.json)
  arena_zh, arena_en  Arena WebDev battles, from research/results/tables/arena_comparisons.csv
  arena     both prompt languages together, from research/results/tables/arena_sites.csv (sign-flip, 20,000 draws, seed 2026)
For local and frontier the unit is the model (mean over its home pages) and p is a two-sided exact permutation test
over every way of labelling that many models Chinese. With 3 Chinese of 6 frontier models the smallest possible p is 0.10.
For Arena the two sites of a battle are compared (Chinese-model site minus US-model site) and p is the sign-flip test
already in arena_comparisons.csv. The measures are rough proxies for what the literature measured, and one source
compared Chinese with Australian sites. No correction for the seven comparisons.
Writes research/results/tables/literature_expectations.csv.
"""
import csv, itertools, json
import numpy as np

src = open("research/analysis/run_comparisons.py").read()
exec(src[src.index("GROUPS = ["):src.index("def paired_stats")])  # MEASURES, value()
LABEL = {k: label for k, label, _ in MEASURES}
EXPECTED = [("visible_elements_first_screen", "Chinese", "Li et al."), ("text_blocks", "Chinese", "Li et al."), ("nav_items", "Chinese", "Alexander et al."),
            ("css_animated_elements", "Chinese", "Li et al."), ("footer_links", "Western", "Li et al."), ("saturation", "Western", "Li et al."),
            ("has_hover_menu", "Western", "Alexander et al.")]
CHINESE = ("qwen/", "zhipu/", "moonshotai/", "deepseek/")
study = [p for p in json.load(open("research/results/study/pages.json")) if p["set"] == "spark"]
SETS = {"local": study + json.load(open("research/results/new-labs/pages.json")), "frontier": json.load(open("research/results/frontier/pages.json"))}
arena = {(r["comparison"], r["measure"]): r for r in csv.DictReader(open("research/results/tables/arena_comparisons.csv"))}
arena_sites = {}
for r in csv.DictReader(open("research/results/tables/arena_sites.csv")):
    arena_sites.setdefault((r["lang"], r["battle"]), {})[r["origin"]] = r
rng = np.random.default_rng(2026)

rows = []
for key, direction, source in EXPECTED:
    for name, pages in SETS.items():
        home = [p for p in pages if p["is_home"]]
        models = sorted({p["model"] for p in home})
        means = np.array([np.nanmean([value(p, key) for p in home if p["model"] == m]) for m in models])
        cn = np.array([m.startswith(CHINESE) for m in models])
        observed = means[cn].mean() - means[~cn].mean()
        null = [means[list(c)].mean() - np.delete(means, list(c)).mean() for c in itertools.combinations(range(len(models)), int(cn.sum()))]
        rows.append(dict(measure=key, label=LABEL[key], literature_higher_on=direction, source=source, dataset=name, china=round(float(means[cn].mean()), 3),
                         us=round(float(means[~cn].mean()), 3), p=round(float(np.mean(np.abs(null) >= abs(observed) - 1e-12)), 4),
                         units=f"{len(models)} models ({int(cn.sum())} Chinese), {len(home)} home pages"))
    for lang in ("zh", "en"):
        r = arena[(f"arena_origin_{lang}_prompt", key)]
        rows.append(dict(measure=key, label=LABEL[key], literature_higher_on=direction, source=source, dataset=f"arena_{lang}", china=round(float(r["mean_china"]), 3),
                         us=round(float(r["mean_us"]), 3), p=round(float(r["p"]), 4), units=f"{r['n']} battles"))
    # Arena with both prompt languages together: Chinese-model site minus US-model site within each battle.
    num = lambda v: float(v) if v not in ("", "nan", None) else np.nan
    both = [(num(v["CN"][key]), num(v["US"][key])) for v in arena_sites.values() if len(v) == 2]
    both = [(c, u) for c, u in both if not (np.isnan(c) or np.isnan(u))]
    diff = np.array([c - u for c, u in both]); observed = diff.mean()
    null = (rng.choice((-1, 1), size=(20000, len(diff))) * diff).mean(1)
    rows.append(dict(measure=key, label=LABEL[key], literature_higher_on=direction, source=source, dataset="arena", china=round(float(np.mean([c for c, _ in both])), 3),
                     us=round(float(np.mean([u for _, u in both])), 3), p=round(float((np.sum(np.abs(null) >= abs(observed) - 1e-12) + 1) / (len(null) + 1)), 4), units=f"{len(both)} battles"))
for r in rows:
    same = (r["china"] > r["us"]) == (r["literature_higher_on"] == "Chinese") if r["china"] != r["us"] else None
    r["same_direction_as_literature"] = "" if same is None else int(same)
    print(f"{r['label'][:30]:30} lit {r['literature_higher_on']:8} {r['dataset']:9} China {r['china']:8.2f} US {r['us']:8.2f} p={r['p']:.3f} same={r['same_direction_as_literature']}  {r['units']}")
with open("research/results/tables/literature_expectations.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, list(rows[0]), lineterminator="\n"); w.writeheader(); w.writerows(rows)
print("wrote research/results/tables/literature_expectations.csv")
