# Does it feel like home?

**Do websites built by Chinese and US AI models look different, and do people in China notice?**

This repository holds a research project in progress: the websites we asked AI models to build, the code that
measures them, the analysis, and the bilingual survey where participants compare pairs of those websites.

[Live findings](https://does-it-feel-like-home.vercel.app/arena/compare) ·
[Browse the generated sites](https://does-it-feel-like-home.vercel.app/arena/ours) ·
[Reproduce the analysis](research/README.md) ·
[Pre-registration](research/preregistration/round2-country-signals.md)

![Five design signals plotted per model](docs/images/signals.png)

> **Status: exploratory.** The results below come from a small number of models and labs, and the five signals were
> chosen after looking at the data. A pre-registered test on new labs has started but is not finished. Nothing here is
> a conclusion about people, cultures or all AI models.

## What we did

1. **Generated websites.** Ten open-weight models from six labs (two in China, four in the US) each built ten kinds
   of website (bank, clothing shop, news, restaurant and so on), once from a Chinese brief and once from an English
   brief. That gave 198 home pages.
2. **Measured every page.** Forty measures per page: structure (elements, links, navigation, text), first-screen
   screenshots (color, visual complexity) and local features (prices in yuan, WeChat, ICP registration lines).
3. **Looked at a second dataset.** The same measures on 406 sites from
   [Arena WebDev](https://huggingface.co/datasets/lmarena-ai/arena-webdev-preferences) battles between a US and a
   Chinese model, where a real voter picked the site they preferred.
4. **Built a survey.** Participants in China see two sites side by side and say which they prefer, how much each
   looks like the websites they use, and which they think a Chinese AI tool made.

## What we have seen so far

| Question | Result |
|---|---|
| Can a classifier tell which of 10 models made a home page? | 56% on site types it had not seen (chance is 10%) |
| Can it tell the country of a lab it has not seen? | 59% balanced accuracy (chance is 50%, exact p = 0.067, six labs) |
| Does a Chinese prompt make a model add local features? | No measurable difference on 15 measures (smallest p = 0.25) |
| Do China-developed models add more local details? | ICP registration line on 25 of 80 sites vs 2 of 118; WeChat on 14 of 80 vs 1 of 118 |
| Which sites win Arena votes? | The site with more elements on the first screen won 63% of 189 battles (p < 0.001) |
| Do Chinese-lab sites win as often as their Arena scores predict? | With Chinese prompts they won 34% of 71 battles; 44% was expected |

Each number is produced by a script in this repository; [research/README.md](research/README.md) lists which one.

![Research notes page](docs/images/learnings.png)

### Limits

- Six labs, two of them in China. Country and lab are hard to separate with so few.
- The local-feature checks are keyword matches. They do not show that a service works or a registration is valid.
- Screenshot similarity and complexity measures have not been checked against human judgments.
- Our sites and the Arena sites were made with different prompts, models and setups, so the two datasets are not a
  controlled comparison.
- "China" and "US" describe where the lab that built a model is based, not users or cultural identity.

## Browse the websites

Every generated site can be opened next to a site from the other group, with the brief it was built from and its
measurements. Model-written code runs in a locked-down frame with no network access.

![Two generated clothing sites side by side](docs/images/site-viewer.png)

## Reproduce the analysis

```sh
python3 -m venv .research-venv
.research-venv/bin/pip install -r research/requirements.txt
PYTHON=.research-venv/bin/python research/reproduce.sh
git diff --stat research data     # empty means every result came out the same
```

This re-runs every analysis step that needs only files in this repository (about half an hour). The last full
re-run, on 2026-12-01, reproduced every committed result. Details, the finding-to-script table and what cannot be
re-run without the Arena data or the model weights are in [research/README.md](research/README.md).

## What is in this repository

| Path | What |
|---|---|
| `research/analysis/` | Tests, classifiers and the exports the findings pages read |
| `research/measures/`, `arena/worker/page-measures.js` | The 40 page measures |
| `research/results/` | Measurements, screenshots and result tables |
| `research/preregistration/` | The plan for the round 2 confirmatory test, written before generation |
| `research/generation/`, `prompts/` | Site briefs in English and Chinese and the generation scripts |
| `sites/`, `all-sites/`, `generations-new-labs/` | The generated websites and the raw model output |
| `arena/` | Selecting, extracting and rendering Arena battles |
| `src/` | The survey and the findings pages (Next.js) |
| `tests/` | Browser checks for the survey |

The Arena dataset and our renders of it are not included; `arena/README.md` explains how to recreate them from
the public dataset.

## Run the app

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the survey and
[http://localhost:3000/arena/compare](http://localhost:3000/arena/compare) for the findings.

The survey stores answers in Postgres. Copy `.env.example` to `.env.local`, set `POSTGRES_URL`, and apply the
schema with `node --env-file=.env.local scripts/apply-schema.mts`. The findings pages need no database.

`npm test` runs the browser checks against a server at `localhost:3000` (override with `STUDY_TEST_URL`). They need
Chrome and remove their own database records.

<details>
<summary><strong>Survey details</strong></summary>

- English and Simplified Chinese flows, each with a short introduction, at least five seconds of viewing per
  website, optional reasons, and nine background questions.
- Participants can mark either website with boxes, circles or highlights and add notes: up to 20 marks per pair,
  stored with a screenshot of what they saw. Screenshots are served only to that participant's session.
- The database also records timing, tab switches, pages visited, load failures and broken-image counts. A session
  that leaves is marked dropped out; coming back resumes it.
- Screens narrower than 1024px see a message asking for a larger screen.
- Contact details still use placeholders and consent text is handled separately from this survey.

</details>

<details>
<summary><strong>Regenerating the survey websites</strong></summary>

The ten briefs in `prompts/` are transcribed from the design team's survey document. `npm run generate` requests
every category from every configured model through OpenRouter (`OPENROUTER_API_KEY`), with a $20 run limit, and
stops after a credit error. Use `npm run generate -- --resume` to finish an interrupted run and
`--types=clothing` to do one category first.

Progress goes to `data/manifest.next.json` and run accounting to `generations/usage.next.json`. The active
manifest changes only after the whole set succeeds, and existing site folders stay available for participants
already assigned to them. Remote images that load are saved locally; broken image URLs are left as they are and
recorded. Every accepted site has at least four pages.

</details>

## Citing and reuse

This is unpublished work in progress. The code, measurements and result files are released under the
[MIT License](LICENSE). Stock photos stored with the generated websites and the Arena data belong to their own
authors and keep their own terms.
