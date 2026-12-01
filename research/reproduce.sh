#!/bin/bash
# Re-run the analysis behind the Arena findings pages and rewrite the result files they read.
# Usage (from the repo root):
#   research/reproduce.sh              # everything that needs only files in this repository
#   research/reproduce.sh --with-arena # also the two steps that read the private Arena renders in arena-data/
# Uses the Python in $PYTHON (default: python3) with research/requirements.txt installed. See research/README.md.
# Afterwards `git diff --stat research data` shows whether any result changed.
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PYTHON:-python3}"
T=research/results/tables
step() { echo; echo "== $*"; "$@"; }

if [ "${1:-}" = "--with-arena" ]; then
  # Study and Arena comparisons, the origin classifier and the per-site tables every later step reads.
  step "$PY" research/analysis/run_comparisons.py . arena-data/experiment-render "$T"
fi

# Classifier checks on the per-site tables (leave_one_lab_out.py shuffles 200 times and takes the longest).
step "$PY" research/analysis/leave_one_lab_out.py "$T"
step "$PY" research/analysis/predict_lab.py "$T"
step "$PY" research/analysis/transfer_classifier.py "$T"

# Our 10 local models: model, lab and country tests; prompt language; the five signals.
step "$PY" research/analysis/lab_country_tests.py . research/results/new-labs/pages.json "$T/new-labs"
step "$PY" research/analysis/own_sites_holdout.py
step "$PY" research/analysis/accessibility.py
step "$PY" research/analysis/literature_expectations.py
step "$PY" research/analysis/country_signals_exploratory.py
step "$PY" research/analysis/export_country_signals.py
step "$PY" research/analysis/prompt_language_local.py

# Files the compare page reads.
step "$PY" research/analysis/export_arena_preference.py
step "$PY" research/analysis/export_dataset_comparison.py
step "$PY" scripts/build-own-sites-index.py

if [ "${1:-}" = "--with-arena" ]; then
  # Screenshot similarity compares our screenshots with the Arena renders.
  step "$PY" research/analysis/site_similarity.py
fi
echo; echo "Done. Check: git diff --stat research data"
