# Reproducing the research findings

Everything shown on the Arena pages (`/arena/compare`, `/arena/ours`) is read from files in this repository that the
scripts below write. This page says which script produces which number, what each script reads, and how to run it.

## Quick start

```sh
python3 -m venv .research-venv
.research-venv/bin/pip install -r research/requirements.txt
PYTHON=.research-venv/bin/python research/reproduce.sh
git diff --stat research data     # empty means every result came out the same
```

`research/reproduce.sh` re-runs every analysis step that needs only files in this repository. Add `--with-arena` to
also run the two steps that read the private Arena renders (see "What is not in the repository").
All random steps use fixed seeds. Expect about half an hour on a laptop: `leave_one_lab_out.py`, `predict_lab.py` and
`lab_country_tests.py` each took roughly ten minutes when last run; the other steps take seconds.

## Last full check

On 2026-12-01 every step was re-run, including `--with-arena`, with the pinned packages on Python 3.11.

- Every result file came out with the same values as the committed one.
- `site-similarity.json` differed only from the eighth decimal place on.
- Seven tables written by `run_comparisons.py` had been committed with Windows line endings; they are now stored the
  way the script writes them, so a re-run leaves `git diff` empty.
- One quoted number was wrong: the compare page gave the five signals' p values as 0.010 to 0.024. The script prints
  0.010, 0.014, 0.019, 0.024 and 0.029 (page length), so the page now says 0.010 to 0.029. The pre-registration still
  has the old range because that document is frozen.

## The pipeline

```
generate sites  ->  measure pages  ->  per-site tables  ->  tests and classifiers  ->  JSON for the pages
```

| Stage | Script | Reads | Writes |
|---|---|---|---|
| Generate the 80 study sites (4 local models, DGX Spark) | `research/generation/gcp/batch.py` | `research/generation/gcp/prompts/`, `prompts-zh/` | `sites/`, `data/manifest.json` (via `scripts/import-local-sites.mts`) |
| Generate the 118 new-lab sites, round 1 (6 models, GCP) | `research/generation/gcp/run-core.sh`, `runs.py` | same prompts | `generations-new-labs/gcp/runs/` |
| Generate round 2 (pre-registered, unfinished) | `research/generation/gcp/run-round2.sh` | same prompts | `generations-new-labs/gcp-round2/runs/` |
| Stage new-lab sites and store their images locally | `scripts/stage-new-sites.mts <runs dir> <out dir>` | `generations-new-labs/gcp/runs/` | `generations-new-labs/sites/` |
| Measure the study sites (40 measures per page) | `research/measures/measure_study_sites.py . research/results/study` | `sites/`, `data/manifest.json`, `arena/worker/page-measures.js` | `research/results/study/pages.json`, `evidence.json`, `shots/` |
| Measure the new-lab sites | `research/measures/measure_study_sites.py . research/results/new-labs generations-new-labs/sites` | `generations-new-labs/sites/` | `research/results/new-labs/pages.json`, `evidence.json`, `shots/` |
| Select Arena battles | `arena/analysis.py` (see `arena/README.md`) | Arena WebDev Preferences dataset | `arena-data/experiment-{zh,en}/pairs.json` |
| Extract and render Arena sites | `arena/extract.py`, `arena/worker/run.py` | the dataset, `pairs.json` | `arena-data/experiment-render/` |
| Comparisons, origin classifier, per-site tables | `research/analysis/run_comparisons.py . arena-data/experiment-render research/results/tables` | `research/results/study/pages.json`, `arena-data/` | `study_sites.csv`, `arena_sites.csv`, `study_comparisons.csv`, `arena_comparisons.csv`, `study_model_means.csv`, `classifier.csv`, `arena_preference.csv`, `arena_evidence.json` |

The measuring step needs Playwright's Chromium (`.research-venv/bin/playwright install chromium`). Model-generated
pages are opened from `file://` with every network request blocked.

## Where each finding comes from

Paths are under `research/results/tables/` unless they start with `research/`.

| Finding on the page | Script | Result file |
|---|---|---|
| Model identity: which of 10 models, on held-out site types | `research/analysis/lab_country_tests.py` | `new-labs/lab_country_tests.csv` |
| Country of an unseen lab and of an unseen model, with exact p | `research/analysis/lab_country_tests.py` | `new-labs/lab_country_tests.csv` |
| China vs US classifier on our own sites with site types, models or labs held out | `research/analysis/own_sites_holdout.py` | `new-labs/own_sites_holdout.csv`, `new-labs/own_sites_holdout_by_unit.csv` |
| China vs US classifier on the study sites and on Arena (four feature sets) | `research/analysis/run_comparisons.py` | `classifier.csv` |
| Origin of a lab never seen, Arena sites | `research/analysis/leave_one_lab_out.py` | `classifier_leave_one_lab_out.csv`, `classifier_leave_one_lab_out_by_lab.csv` |
| Which lab (Arena) or which model (study) | `research/analysis/predict_lab.py` | `predict_lab.csv`, `predict_lab_by_class.csv` |
| Does the classifier carry over between the two datasets | `research/analysis/transfer_classifier.py` | `classifier_transfer.csv` |
| The five country signals and their model-level p and q values | `research/analysis/country_signals_exploratory.py` (prints) | none; the numbers are quoted on the compare page and in the pre-registration |
| Per-page values behind the signal plots and the local-feature counts | `research/analysis/export_country_signals.py` | `research/results/new-labs/country-signals.json`, `arena-country-signals.json` |
| Prompt language and local features (15 measures) | `research/analysis/prompt_language_local.py` | `new-labs/prompt_language_local.csv` |
| Arena votes: Chinese win rate vs expected, which signal the winner had more of, win rate by lab | `research/analysis/export_arena_preference.py` | `arena-preference.json` |
| Arena vs our study, paired comparisons | `research/analysis/export_dataset_comparison.py` | `dataset-comparison.json` |
| Screenshot similarity | `research/analysis/site_similarity.py` | `site-similarity.json` |
| Text blocks per home page, China vs US models (computed on the page) | `src/components/arena-learnings.tsx` | reads `research/results/study/pages.json` |
| List of our own sites on `/arena/ours` | `scripts/build-own-sites-index.py` | `data/own-sites-index.json` |
| Automated accessibility of our own sites: per model, China vs US, prompt language, which checks fail | `research/measures/measure_accessibility.py` (axe-core run), then `research/analysis/accessibility.py` | `research/results/{study,new-labs}/accessibility.json`, `accessibility_models.csv`, `accessibility_tests.csv`, `accessibility_rules.csv` |
| Automated accessibility of Arena sites (run in progress; needs the private Arena data and Docker) | `arena/worker/render.mjs`, then `research/analysis/arena_accessibility.py` | `arena_accessibility_*.csv` once the run is complete |
| Literature-described differences (density, navigation, footer links, saturation) in local, frontier and Arena sites | `research/analysis/literature_expectations.py` | `literature_expectations.csv` |
| Round 2 confirmatory test (not run yet) | `research/analysis/round2_confirm.py` | plan in `research/preregistration/round2-country-signals.md` |

The 40 measures are defined in `arena/worker/page-measures.js` (page structure and text checks) and
`research/measures/pixels.py` (screenshot measures); `src/lib/arena/study-measures.ts` holds the descriptions the page shows.

## What is not in the repository

- **The Arena dataset and renders** (`arena-data/`, about 3 GB). The battles come from the public
  [Arena WebDev Preferences](https://huggingface.co/datasets/lmarena-ai/arena-webdev-preferences) dataset; the selection
  files record its SHA-256, the model-origin mapping's SHA-256 and the seed. Re-creating the renders needs the dataset,
  Docker and the commands in `arena/README.md`. Without them, `run_comparisons.py` and `site_similarity.py` cannot run,
  but their outputs are committed and every later step runs from those.
- **Model weights and GPUs.** Generation used Ollama models on a DGX Spark and a GCP A100. A new generation run gives
  different sites, so the generated sites themselves are committed (`sites/`, `generations-new-labs/`, `all-sites/`).
- **`all-sites/index.csv`** was put together when the sites were copied into `all-sites/`; there is no script for it.

## Older exploratory charts

`research/arena-charts/` and `research/study-site-measures/` hold the first pilot charts with their own scripts and
input files. They are not shown on the current pages.
