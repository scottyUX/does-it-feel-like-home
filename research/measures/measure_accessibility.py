"""Run automated accessibility checks (axe-core) on every measured page of our own generated sites.

Usage: python research/measures/measure_accessibility.py  (from the repo root, after `npm install`)
Pages and labels come from the existing measurements, so this covers exactly the pages the other analyses use:
research/results/study/pages.json (sites/<id>/) and research/results/new-labs/pages.json (generations-new-labs/sites/<id>/).
Each page is opened from file:// in headless Chromium (zh-CN locale, 1440x900) with every non-file request blocked,
the same way as measure_study_sites.py, then axe-core runs its WCAG 2.0/2.1/2.2 level A and AA rules and its
best-practice rules. The rule ids, tags and settings are in arena/worker/axe-run.js, shared with the Arena worker.

For each page we keep, per rule: violations (elements that fail), incomplete (axe could not decide, for example text
over an image) and the number of rules that passed. Automated checks cover only part of accessibility: they cannot
tell whether a page is usable with a keyboard or a screen reader.
Writes research/results/study/accessibility.json and research/results/new-labs/accessibility.json.
"""
import json, os
from playwright.sync_api import sync_playwright

ROOT = os.getcwd()
AXE = open(os.path.join(ROOT, "node_modules/axe-core/axe.min.js"), encoding="utf-8").read()
RUN = open(os.path.join(ROOT, "arena/worker/axe-run.js"), encoding="utf-8").read() + "\nrunAxe()"
SETS = (("research/results/study", "sites"), ("research/results/new-labs", "generations-new-labs/sites"))
KEEP = ("site", "page", "is_home", "type", "model", "origin", "prompt", "set")

with sync_playwright() as p:
    browser = p.chromium.launch()
    for results, folder in SETS:
        rows = []
        for measured in json.load(open(os.path.join(ROOT, results, "pages.json"), encoding="utf-8")):
            row = {k: measured[k] for k in KEEP}
            path = os.path.join(ROOT, folder, measured["site"], measured["page"])
            page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="zh-CN")
            page.route("**/*", lambda route: route.continue_() if route.request.url.startswith("file://") else route.abort())
            try:
                page.goto("file://" + path, wait_until="load", timeout=30000)
                page.wait_for_timeout(1500)
                page.evaluate(AXE)
                row.update(page.evaluate(RUN))
            except Exception as error:  # keep the page in the file so a failure is visible, not silently dropped
                row["error"] = str(error)[:300]
            page.close()
            rows.append(row)
            if measured["is_home"]:
                print(measured["site"], measured["model"], "error" if "error" in row else f"{len(row['violations'])} rules violated", flush=True)
        with open(os.path.join(ROOT, results, "accessibility.json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, indent=1, ensure_ascii=False)
        print(f"{len(rows)} pages, {sum('error' in r for r in rows)} errors -> {results}/accessibility.json", flush=True)
    browser.close()
