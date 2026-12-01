import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { type SimilarityData } from "@/components/arena-similarity";
import { ArenaDatasetComparison, type ComparisonRow } from "@/components/arena-dataset-comparison";
import { ArenaPreference, type ArenaPreferenceData } from "@/components/arena-preference";
import { CountrySignalPlots, type SignalPage } from "@/components/country-signal-plots";
import { ModelsCard } from "@/components/models-card";
import { ArenaLearnings } from "@/components/arena-learnings";
import { ArenaMeasureList } from "@/components/arena-measure-list";
import { measureGroups } from "@/lib/arena/study-measures";
import "../research.css";

export const instant = false;

// Both written by research/analysis/export_country_signals.py.
// Each path is written out in full at its readFile call so the build bundles only these two files.
const readOurs = () => readFile(path.join(process.cwd(), "research/results/new-labs/country-signals.json"), "utf8");
const readArena = () => readFile(path.join(process.cwd(), "research/results/tables/arena-country-signals.json"), "utf8");
const tabs = [{ key: "ours", label: "Our generated sites" }, { key: "arena", label: "Arena WebDev" }, { key: "comparison", label: "Arena vs our study" }, { key: "learned", label: "What we learned" }] as const;

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const selected = (await searchParams).data;
  const tab = selected === "arena" ? "arena" : selected === "comparison" ? "comparison" : selected === "learned" ? "learned" : "ours";
  if (tab === "learned") {
    const [pages, tests, holdout, holdoutUnits, promptLanguage, preference, a11yModels, a11yTests, a11yRules, profiles, literature, frontierTests, arenaKnown, arenaLab] = await Promise.all([
      readOurs().then((value) => JSON.parse(value) as SignalPage[]).catch(() => [] as SignalPage[]),
      readFile(path.join(process.cwd(), "research/results/tables/new-labs/lab_country_tests.csv"), "utf8").catch(() => ""),
      // Both written by research/analysis/own_sites_holdout.py.
      readFile(path.join(process.cwd(), "research/results/tables/new-labs/own_sites_holdout.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/new-labs/own_sites_holdout_by_unit.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/new-labs/prompt_language_local.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/arena-preference.json"), "utf8").then((value) => JSON.parse(value) as ArenaPreferenceData).catch(() => null),
      // Written by research/analysis/accessibility.py.
      readFile(path.join(process.cwd(), "research/results/tables/accessibility_models.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/accessibility_tests.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/accessibility_rules.csv"), "utf8").catch(() => ""),
      // Written by research/analysis/lab_country_tests.py.
      readFile(path.join(process.cwd(), "research/results/tables/new-labs/model_profiles.csv"), "utf8").catch(() => ""),
      // Written by research/analysis/literature_expectations.py.
      readFile(path.join(process.cwd(), "research/results/tables/literature_expectations.csv"), "utf8").catch(() => ""),
      // Written by frontier_models.py, run_comparisons.py and leave_one_lab_out.py.
      readFile(path.join(process.cwd(), "research/results/tables/frontier/tests.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/classifier.csv"), "utf8").catch(() => ""),
      readFile(path.join(process.cwd(), "research/results/tables/classifier_leave_one_lab_out.csv"), "utf8").catch(() => ""),
    ]);
    return <main className="paper-page"><ArenaLearnings pages={pages} tests={tests} holdout={holdout} holdoutUnits={holdoutUnits} promptLanguage={promptLanguage} preference={preference} accessibility={{ models: a11yModels, tests: a11yTests, rules: a11yRules }} profiles={profiles} crossDataset={{ frontier: frontierTests, arenaKnown, arenaLab }} literature={literature} /></main>;
  }
  if (tab === "comparison") {
    const rows = await readFile(path.join(process.cwd(), "research/results/tables/dataset-comparison.json"), "utf8").then((value) => JSON.parse(value) as ComparisonRow[]).catch(() => [] as ComparisonRow[]);
    const similarity = await readFile(path.join(process.cwd(), "research/results/tables/site-similarity.json"), "utf8").then((value) => JSON.parse(value) as SimilarityData).catch(() => null);
    return <main className="arena-dashboard arena-compare-page"><Link href="/arena" className="arena-compare-back">← Back</Link><div className="arena-compare-heading"><p className="arena-eyebrow">EXPLORATORY ANALYSIS</p><h1>Arena vs our study</h1><p>Compare paired design signals across two datasets.</p></div><nav className="data-tabs" aria-label="Data set">{tabs.map((item) => <Link key={item.key} href={item.key === "ours" ? "/arena/compare" : `/arena/compare?data=${item.key}`} aria-current={item.key === tab ? "page" : undefined}>{item.label}</Link>)}</nav>{rows.length ? <ArenaDatasetComparison rows={rows} similarity={similarity} /> : <p>Comparison data unavailable. Run <code>python3 research/analysis/export_dataset_comparison.py</code>.</p>}</main>;
  }
  const pages = await (tab === "arena" ? readArena() : readOurs())
    .then((value) => JSON.parse(value) as SignalPage[]).catch(() => [] as SignalPage[]);
  const preference = tab === "arena" ? await readFile(path.join(process.cwd(), "research/results/tables/arena-preference.json"), "utf8")
    .then((value) => JSON.parse(value) as ArenaPreferenceData).catch(() => null) : null;
  const distinct = (key: "model" | "lab" | "type", origin?: string) => new Set(pages.filter((page) => !origin || page.origin === origin).map((page) => page[key])).size;
  const labs = (origin: string) => [...new Set(pages.filter((page) => page.origin === origin).map((page) => page.lab))].sort().join(", ");
  const byPrompt = `${pages.filter((page) => page.prompt === "zh").length} from Chinese prompts, ${pages.filter((page) => page.prompt === "en").length} from English`;
  const measures = { label: "Measures", value: measureGroups.reduce((n, group) => n + group.measures.length, 0), note: "Page structure, screenshots and local features" };
  const cards = tab === "ours" ? [
    { label: "Home pages", value: pages.length, note: byPrompt },
    { label: "Models", value: distinct("model"), note: `${distinct("model", "China")} Chinese, ${distinct("model", "US")} US, run locally` },
    { label: "Labs", value: distinct("lab"), note: `China: ${labs("China")}. US: ${labs("US")}` },
    { label: "Site types", value: distinct("type"), note: "Each asked for once per prompt language" },
    measures,
  ] : [
    { label: "Sites", value: pages.length, note: byPrompt },
    { label: "Battles", value: new Set(pages.map((page) => page.site.replace(/-[ab]$/, ""))).size, note: "Each a US model against a Chinese model on the same prompt" },
    { label: "Models", value: distinct("model"), note: `${distinct("model", "China")} Chinese, ${distinct("model", "US")} US` },
    { label: "Labs", value: distinct("lab"), note: `China: ${labs("China")}. US: ${labs("US")}` },
    measures,
  ];
  return <main className="arena-dashboard arena-compare-page">
    <Link href="/arena" className="arena-compare-back">← Back</Link>
    <div className="arena-compare-heading"><p className="arena-eyebrow">EXPLORATORY ANALYSIS</p><h1>{tab === "ours" ? "Five signals that separate Chinese and US models" : "Do the five signals show up on Arena?"}</h1><p>{tab === "ours"
      ? `${pages.length} home pages from ${distinct("model")} local models, each asked for ${distinct("type")} site types with a Chinese and an English prompt.`
      : `${pages.length} sites from Arena WebDev battles between a US and a Chinese model, July 2026.`}</p></div>
    <nav className="data-tabs" aria-label="Data set">{tabs.map((item) => <Link key={item.key} href={item.key === "ours" ? "/arena/compare" : `/arena/compare?data=${item.key}`} aria-current={tab === item.key ? "page" : undefined}>{item.label}</Link>)}</nav>
    {pages.length > 0 && <div className="data-cards">{cards.map((card) => card.label === "Models"
      ? <ModelsCard key={card.label} pages={pages} note={card.note} />
      : <div className="arena-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong><small>{card.note}</small></div>)}</div>}
    {preference && <ArenaPreference data={preference} />}
    <div className="arena-compare-notice">{tab === "ours"
      ? <>Exploratory · These five came out on top of 40 measures after we looked at the data, so they are hypotheses, not findings (exact model-level p 0.010 to 0.029 each, q = 0.11 after correcting for 40 measures). &ldquo;Model pairs agreeing&rdquo; counts how many of the 24 Chinese–US model pairs have the Chinese model higher. A pre-registered test on new labs is pending.</>
      : <>A second look · The five signals were picked on our own sites; this tab shows the same measures on Arena, where they were not chosen. Arena sites start from a shared starter template, and voters and prompts are self-selected. Rows are labs because most of the {distinct("model")} models have only a few sites; &ldquo;Lab pairs agreeing&rdquo; counts the Chinese–US lab pairs with the Chinese lab higher.</>}</div>
    {pages.length ? <CountrySignalPlots key={tab} pages={pages} rowBy={tab === "arena" ? "lab" : "model"} /> : <p className="arena-empty">No data. Run <code>python research/analysis/export_country_signals.py</code> from the repo root.</p>}
    <ArenaMeasureList pages={pages} rowBy={tab === "arena" ? "lab" : "model"} />
  </main>;
}
