"""Automated accessibility of Arena WebDev sites: Chinese vs US model within each battle, and does it go with the vote?

Usage: python research/analysis/arena_accessibility.py  (from the repo root)
Reads the axe-core results the Arena worker writes (arena-data/experiment-a11y/render-{zh,en}/<battle>/<side>/accessibility.json,
private, not in the repository) and research/results/tables/arena_sites.csv for each site's model, origin and vote.
Uses whatever battles have both sides checked, so it can be run while the worker is still going; the output says how many.
Per site, the same summary as accessibility.py: WCAG A/AA rules failed, failing elements, serious or critical rules,
best-practice rules failed, rules axe could not decide.
  Chinese vs US: each battle has one of each on the same prompt; difference = Chinese-model site minus US-model site.
    Two-sided sign-flip permutation test over battles (20,000 draws, seed 2026).
  Votes: in battles with a decided vote where the two sites differ, how often the site failing fewer rules won;
    exact two-sided binomial p against 50%.
Battles reuse models, so they are not independent and these p values are optimistic.
Writes research/results/tables/arena_accessibility_sites.csv, arena_accessibility_tests.csv and arena_accessibility_rules.csv.
"""
import csv, json, math, os
import numpy as np

T = "research/results/tables/"
RENDER = "arena-data/experiment-a11y/render-{}"
METRICS = [("wcag_rules_failed", "WCAG rules failed"), ("wcag_elements_failed", "Elements failing a WCAG rule"),
           ("serious_rules_failed", "Serious or critical WCAG rules failed"), ("best_practice_failed", "Best-practice rules failed"),
           ("unsure_rules", "WCAG rules axe could not decide")]
rng = np.random.default_rng(2026)

sites, failed_rules, skipped = [], {}, 0
for meta in csv.DictReader(open(T + "arena_sites.csv", encoding="utf-8")):
    path = os.path.join(RENDER.format(meta["lang"]), meta["battle"], meta["side"], "accessibility.json")
    if not os.path.isfile(path):
        continue
    result = json.load(open(path, encoding="utf-8"))
    if "error" in result:
        skipped += 1; continue
    wcag = [r for r in result["violations"] if r["wcag"]]
    key = (meta["battle"], meta["side"])
    failed_rules[key] = {r["id"]: r for r in result["violations"]}
    sites.append({"battle": meta["battle"], "side": meta["side"], "lang": meta["lang"], "model": meta["model"],
                  "origin": "China" if meta["origin"] == "CN" else "US", "won": meta["won"], "category": meta["category"],
                  "wcag_rules_failed": len(wcag), "wcag_elements_failed": sum(r["nodes"] for r in wcag),
                  "serious_rules_failed": sum(r["impact"] in ("serious", "critical") for r in wcag),
                  "best_practice_failed": sum(not r["wcag"] for r in result["violations"]),
                  "unsure_rules": sum(r["wcag"] for r in result["incomplete"]), "axe_version": result["axe_version"]})

by_battle = {}
for s in sites:
    by_battle.setdefault((s["lang"], s["battle"]), {})[s["origin"]] = s
pairs = {k: v for k, v in by_battle.items() if len(v) == 2}
total = sum(1 for _ in csv.DictReader(open(T + "arena_sites.csv", encoding="utf-8"))) // 2
print(f"{len(sites)} sites checked ({skipped} could not be checked); {len(pairs)} of {total} battles have both sides")


def sign_flip(d):
    d = np.array(d, float); observed = d.mean()
    null = (rng.choice((-1, 1), size=(20000, len(d))) * d).mean(1)
    return observed, float((np.sum(np.abs(null) >= abs(observed) - 1e-12) + 1) / (len(null) + 1))


def binom_two_sided(k, n):
    p = sum(math.comb(n, i) for i in range(n + 1) if math.comb(n, i) <= math.comb(n, k)) / 2 ** n
    return min(1.0, p)


tests = []
for lang in ("all", "zh", "en"):
    chosen = [v for (l, _), v in pairs.items() if lang in ("all", l)]
    if len(chosen) < 5:
        continue
    for key, label in METRICS:
        cn = [v["China"][key] for v in chosen]; us = [v["US"][key] for v in chosen]
        diff, p = sign_flip(np.array(cn) - np.array(us))
        tests.append({"question": "Chinese-model site minus US-model site, same battle", "prompts": lang, "measure": label, "battles": len(chosen),
                      "chinese_mean": round(float(np.mean(cn)), 3), "us_mean": round(float(np.mean(us)), 3), "difference": round(diff, 3), "p": round(p, 4)})
    for key, label in METRICS[:2]:
        decided = [v for v in chosen if {v["China"]["won"], v["US"]["won"]} == {"0", "1"} or {float(v["China"]["won"] or 0), float(v["US"]["won"] or 0)} == {0.0, 1.0}]
        differ = [v for v in decided if v["China"][key] != v["US"][key]]
        wins = sum(float(min(v.values(), key=lambda s: s[key])["won"]) == 1 for v in differ)
        if differ:
            tests.append({"question": "Site with fewer failures won the vote", "prompts": lang, "measure": label, "battles": len(differ),
                          "chinese_mean": "", "us_mean": "", "difference": round(wins / len(differ), 3), "p": round(binom_two_sided(wins, len(differ)), 4)})
for t in tests:
    print(f"{t['question'][:36]:36} {t['prompts']:3} {t['measure'][:36]:36} n={t['battles']:3}  CN {t['chinese_mean']!s:6} US {t['us_mean']!s:6} diff/share {t['difference']:+.3f}  p={t['p']:.3f}")

rule_rows = []
for rule in sorted({i for f in failed_rules.values() for i in f}):
    info = next(f[rule] for f in failed_rules.values() if rule in f)
    share = lambda origin: round(float(np.mean([rule in failed_rules[(s["battle"], s["side"])] for s in sites if s["origin"] == origin])), 3)
    rule_rows.append({"rule": rule, "kind": "WCAG" if info["wcag"] else "best practice", "impact": info["impact"],
                      "all_sites": round(float(np.mean([rule in f for f in failed_rules.values()])), 3), "china_model_sites": share("China"), "us_model_sites": share("US")})
rule_rows.sort(key=lambda r: (r["kind"] != "WCAG", -r["all_sites"]))
print()
for r in rule_rows[:12]:
    print(f"{r['rule']:30} {r['kind']:13} {r['impact'] or '':9} all {r['all_sites']:.0%}  China {r['china_model_sites']:.0%}  US {r['us_model_sites']:.0%}")
for name, data in (("arena_accessibility_sites.csv", sites), ("arena_accessibility_tests.csv", tests), ("arena_accessibility_rules.csv", rule_rows)):
    if data:
        with open(T + name, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, list(data[0]), lineterminator="\n"); w.writeheader(); w.writerows(data)
print("\nwrote", T + "arena_accessibility_{sites,tests,rules}.csv")
