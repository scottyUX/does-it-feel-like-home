import Link from "next/link";
import type { ReactNode } from "react";
import type { ArenaPreferenceData } from "@/components/arena-preference";
import type { SignalPage } from "@/components/country-signal-plots";
import { measureGroups } from "@/lib/arena/study-measures";

type Props = { pages: SignalPage[]; tests: string; holdout: string; holdoutUnits: string; promptLanguage: string; preference: ArenaPreferenceData | null; accessibility: { models: string; tests: string; rules: string }; profiles: string; crossDataset: { frontier: string; arenaKnown: string; arenaLab: string }; literature: string };
type Status = "supported" | "not-supported" | "mixed" | "partly" | "first" | "untested" | "running";

const statusLabels: Record<Status, string> = { supported: "Supported in this sample", "not-supported": "Not supported so far", mixed: "Mixed evidence", partly: "Partly answered", first: "First evidence", untested: "Not tested yet", running: "In progress" };
const round = (number: number) => Math.round(Number((number * 100).toFixed(6)));
const percent = (value: string | number | undefined) => { const number = Number(value); return value !== undefined && value !== "" && Number.isFinite(number) ? `${round(number)}%` : "Unavailable"; };

// Splits one CSV line, keeping commas inside double quotes.
function cells(line: string) {
  return (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).slice(0, -1).map((cell) => cell.replace(/,$/, "").replace(/^"|"$/g, "").replaceAll('""', '"'));
}
function csvRows(csv: string) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (!header) return [];
  const keys = cells(header);
  return lines.map((line) => Object.fromEntries(cells(line).map((cell, index) => [keys[index], cell])) as Record<string, string>);
}
// Table 3 rows: what the classifier has already seen of the model it is judging, and what the result tells us.
const familiarity: Record<string, { seen: string; meaning: string }> = {
  "site type": { seen: "The same model, on other kinds of site", meaning: "It can recognize the model and look up its country." },
  model: { seen: "Other models from the same lab, but not this model", meaning: "Less to go on, and accuracy drops." },
  lab: { seen: "Nothing from this lab", meaning: "The real test of a shared country style. Still above guessing, but by too little to confirm with six labs." },
};
function AccuracyBar({ value, muted }: { value: number; muted?: boolean }) {
  return <span className="paper-bar-cell"><strong>{`${round(value)}%`}</strong><span className={`paper-bar${muted ? " paper-bar-muted" : ""}`} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} /><b /></span></span>;
}

const repo = "https://github.com/scottyUX/does-it-feel-like-home";

function Question({ id, number, status, question, answer, needed, children }: { id: string; number: string; status: Status; question: string; answer: ReactNode; needed?: ReactNode; children?: ReactNode }) {
  return <section className="paper-question" id={id.toLowerCase()}>
    <h3><span className="paper-number">{number}</span>{question}</h3>
    <p className="paper-meta"><span className="paper-rq">{id}</span><span className={`rq-status rq-${status}`}>{statusLabels[status]}</span></p>
    <p className="paper-answer"><strong>Answer so far.</strong> {answer}</p>
    {children}
    {needed && <p className="paper-needed"><strong>What would settle it.</strong> {needed}</p>}
  </section>;
}
function Caption({ n, children }: { n: number; children: ReactNode }) {
  return <p className="paper-caption"><strong>Table {n}.</strong> {children}</p>;
}

const pValue = (value: string | undefined) => { const number = Number(value); return value === undefined || value === "" || !Number.isFinite(number) ? "unavailable" : number < 0.001 ? "< 0.001" : `= ${number.toFixed(2)}`; };
const ruleLabels: Record<string, string> = { "color-contrast": "Text contrast too low", "target-size": "Tap target too small", label: "Form field without a label", "select-name": "Dropdown without a name", "image-alt": "Image without alt text", "link-name": "Link without readable text", "button-name": "Button without readable text", region: "Content outside page landmarks", "landmark-one-main": "No main landmark", "heading-order": "Heading levels skipped", "page-has-heading-one": "No top-level heading" };

export function ArenaLearnings({ pages, tests, holdout, holdoutUnits, promptLanguage, preference, accessibility, profiles, crossDataset, literature }: Props) {
  const recognised = csvRows(profiles).filter((row) => row.recognised !== undefined).sort((a, b) => Number(b.recognised) - Number(a.recognised));
  const measureCount = measureGroups.reduce((sum, group) => sum + group.measures.length, 0);
  const a11yModels = csvRows(accessibility.models).sort((a, b) => Number(b.pages_with_no_wcag_failure) - Number(a.pages_with_no_wcag_failure));
  const a11yTest = (question: string, measure: string) => csvRows(accessibility.tests).find((row) => row.question.startsWith(question) && row.measure === measure);
  const a11yRules = csvRows(accessibility.rules).filter((row) => Number(row.all_pages) >= 0.1);
  const modelsDiffer = a11yTest("Do the 10 models differ", "Share of pages with no WCAG failure");
  const countryA11y = a11yTest("China vs US", "WCAG rules failed"), languageA11y = a11yTest("Chinese vs English prompt", "WCAG rules failed");
  const a11yPages = a11yModels.reduce((sum, row) => sum + Number(row.home_pages), 0);
  const cleanShare = a11yPages ? a11yModels.reduce((sum, row) => sum + Number(row.home_pages) * Number(row.pages_with_no_wcag_failure), 0) / a11yPages : NaN;
  const contrast = csvRows(accessibility.rules).find((row) => row.rule === "color-contrast");
  const a11yReady = a11yModels.length > 0 && modelsDiffer !== undefined;
  const a11yStatus: Status = !a11yReady ? "running" : Number(modelsDiffer?.p) < 0.05 ? "supported" : "not-supported";
  const shortModel = (name: string) => name.split("/")[1] ?? name;
  const literatureRows = csvRows(literature);
  const literatureSets = [{ key: "local", label: "Local models" }, { key: "frontier", label: "Frontier models" }, { key: "arena", label: "Arena" }];
  const formatMean = (value: string) => { const number = Number(value); return Math.abs(number) >= 20 ? number.toFixed(0) : Math.abs(number) >= 1 ? number.toFixed(1) : number.toFixed(2); };
  const literatureMeasures = literatureRows.filter((row) => row.dataset === "local" && !["has_hover_menu", "css_animated_elements"].includes(row.measure));
    const localChecks = measureGroups.find((group) => group.name === "Features and local conventions")?.measures ?? [];
  const rate = (rows: SignalPage[], key: string, origin: SignalPage["origin"]) => { const values = rows.filter((page) => page.origin === origin).map((page) => page.values[key]).filter((value): value is number => typeof value === "number" && Number.isFinite(value)); return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN; };
  const share = (rows: SignalPage[], key: string, origin: SignalPage["origin"]) => { const value = rate(rows, key, origin); return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "Unavailable"; };
  const neverFound = localChecks.filter((check) => rate(pages, check.key, "China") === 0 && rate(pages, check.key, "US") === 0);
  const perModelChecks = [...localChecks].sort((x, y) => Math.abs(rate(pages, y.key, "China") - rate(pages, y.key, "US")) - Math.abs(rate(pages, x.key, "China") - rate(pages, x.key, "US"))).slice(0, 5);
  const modelNames = [...new Set(pages.map((page) => page.model))].sort((x, y) => { const of = (name: string) => pages.find((page) => page.model === name)!; return of(x).origin.localeCompare(of(y).origin) || of(x).lab.localeCompare(of(y).lab) || x.localeCompare(y); });
  const test = (prefix: string) => csvRows(tests).find((row) => row.test.startsWith(prefix));
  const model = test("Which of 10 models"), labOfModel = test("Lab of an unseen model"), country = test("Country of an unseen lab");
  const all = csvRows(holdout).filter((row) => row.sites_used.startsWith("All"));
  const allBy = (heldOut: string) => percent(all.find((row) => row.held_out === heldOut)?.balanced_accuracy);
  const studyOnly = csvRows(holdout).filter((row) => row.sites_used.startsWith("Study"));
  const studyBy = (heldOut: string) => percent(studyOnly.find((row) => row.held_out === heldOut)?.balanced_accuracy);
  const labRows = csvRows(holdoutUnits).filter((row) => row.sites_used.startsWith("All") && row.held_out === "lab").sort((a, b) => a.origin.localeCompare(b.origin) || Number(b.correct) - Number(a.correct));
  const language = csvRows(promptLanguage).filter((row) => Number.isFinite(Number(row.p)));
  const smallestP = language.length ? Math.min(...language.map((row) => Number(row.p))).toFixed(2) : null;
  const votes = (preference?.signals ?? []).flatMap((signal) => signal.prompt === "all" && signal.p !== null && signal.share !== null ? [{ ...signal, p: signal.p, share: signal.share }] : []).sort((a, b) => a.p - b.p);
  const topVote = votes[0];

  const frontierTest = (sites: string, test: string) => csvRows(crossDataset.frontier).find((row) => row.sites.startsWith(sites) && row.test.startsWith(test));
  const arenaKnown = csvRows(crossDataset.arenaKnown).find((row) => row.dataset === "Arena, Chinese prompts" && row.features === "All measures");
  const arenaLab = csvRows(crossDataset.arenaLab).find((row) => row.dataset === "Arena, Chinese prompts" && row.classifier === "Logistic regression");
  const frontierLab = frontierTest("Frontier", "China vs US (lab held out)");
  const datasets = [
    { name: "Our local models", detail: "198 home pages · 6 labs, 2 in China", known: all.find((row) => row.held_out === "site type")?.balanced_accuracy, unseen: all.find((row) => row.held_out === "lab")?.balanced_accuracy },
    { name: "Frontier models", detail: "99 home pages · 6 labs, 3 in China", known: frontierTest("Frontier", "China vs US (site type held out)")?.result, unseen: frontierLab?.result },
    { name: "Arena WebDev, Chinese prompts", detail: `${arenaLab?.sites ?? "203"} sites · ${arenaLab?.labs ?? "11"} labs, ${arenaLab?.chinese_labs ?? "7"} in China`, known: arenaKnown?.accuracy, unseen: arenaLab?.balanced_accuracy },
  ].filter((row) => row.known !== undefined && row.unseen !== undefined);
  const transfer = frontierTest("Train local, test frontier", "China vs US");
  const transferShares = (transfer?.detail ?? "").split("; ").map((part) => Number(part.split(" ").pop()?.replace("%", "")));
  const allCalledOneCountry = transfer !== undefined && Number(transfer.result) === 0.5 && transferShares.every((share) => share === 0 || share === 100);
  const questions: { id: string; status: Status; question: string; short: ReactNode }[] = [
    { id: "RQ1", status: "supported", question: "Do AI models leave a recognizable design signature in the websites they generate?", short: <>Yes: the right model out of 10 was picked {percent(model?.accuracy)} of the time (guessing is {percent(model?.chance)}).</> },
    { id: "RQ2", status: "supported", question: "Is a model’s design signature its own, rather than shared across its lab or country?", short: <>Yes: in three datasets, a classifier can tell China-developed from US-developed models only when it already knows the model.</> },
    { id: "RQ3", status: "supported", question: "Do models differ in how much they localize a site for a Chinese audience, and does the prompt language change that?", short: <>Yes: some models add many China-specific details and others none, led by Alibaba’s Qwen models. The prompt language made no detectable difference.</> },
    { id: "RQ4", status: "mixed", question: "Do AI-generated sites show the design differences documented between Chinese and Western websites?", short: <>Mixed. Density differences appear among our small local models, as the literature describes, but not in the frontier models or on Arena, and footer links run the other way.</> },
    { id: "RQ5", status: "untested", question: "Can people in China tell which sites came from Chinese-developed models, and do those sites feel more familiar?", short: <>No data yet. This is what the survey is for. In Arena votes, busier first screens and longer pages won more often.</> },
    { id: "RQ6", status: a11yStatus, question: "Do models differ in the accessibility of the sites they generate?", short: a11yReady ? <>Yes, on automated checks: pages with no WCAG failure range from {percent(a11yModels.at(-1)?.pages_with_no_wcag_failure)} to {percent(a11yModels[0]?.pages_with_no_wcag_failure)} by model. Country does not explain it.</> : <>Automated checks are running on our sites and the Arena sites.</> },
  ];
  const q = (id: string) => ({ ...questions.find((item) => item.id === id)!, number: `2.${id.slice(2)}` });

  return <article className="paper">
    <nav className="paper-nav" aria-label="Project"><span>Does it feel like home?</span><div><Link href="/arena/compare?data=learned" aria-current="page">Findings</Link><Link href="/arena/compare">Data explorer</Link><Link href="/arena/ours">Generated sites</Link><a href={repo} target="_blank" rel="noreferrer">Code ↗</a></div></nav>

    <header className="paper-header">
      <p className="paper-kicker">Working notes · exploratory</p>
      <h1>Does it feel like home?</h1>
      <p className="paper-subtitle">Do websites built by Chinese and US AI models look different, and do people in China notice?</p>
      <p className="paper-byline">The “Does it feel like home?” project · Updated December 2026 · Not peer reviewed</p>
      <div className="paper-links"><a href={repo} target="_blank" rel="noreferrer">Code and data</a><a href={`${repo}/blob/main/research/README.md`} target="_blank" rel="noreferrer">Reproduce</a><a href={`${repo}/blob/main/research/preregistration/round2-country-signals.md`} target="_blank" rel="noreferrer">Pre-registration</a><Link href="/arena/compare">Data explorer</Link><Link href="/arena/ours">Browse the sites</Link></div>
    </header>

    <section className="paper-abstract" aria-labelledby="abstract-heading"><h2 id="abstract-heading">Summary</h2>
      <p>AI models now write whole websites from a short brief. We ask whether models developed in China and in the US produce measurably different designs, and whether people in China notice. Ten open-weight models from six labs each built ten kinds of website from a Chinese and an English brief. We measured the {pages.length || 198} home pages on 40 properties and compared them with 406 sites from Arena WebDev battles, where a voter chose the site they preferred.</p>
      <p>Individual models are recognizable from their designs: a classifier names the right one of ten {percent(model?.accuracy)} of the time, against {percent(model?.chance)} by guessing. That does not extend to country. Telling China from the US falls to {allBy("lab")} when the classifier meets a lab it has not seen, so these data do not support a shared national style. Some China-developed models, mainly Alibaba’s Qwen models, added more China-specific details, and the prompt language made no detectable difference.{literatureRows.length > 0 ? <> The design differences reported between Chinese and Western websites appear in only one of our three datasets.</> : null}{topVote ? <> In Arena votes, the site with more {topVote.label.toLowerCase()} won {percent(topVote.share)} of the time.</> : null}{a11yReady ? <> On automated accessibility checks, {percent(cleanShare)} of home pages had no WCAG failure, with large differences between models and none between countries.</> : null} A survey with participants in China is built but has not run.</p>
      <p className="paper-warning">All results are exploratory. They come from six labs, two of them in China, and are not conclusions about people, cultures or all AI models.</p>
    </section>

    <nav className="paper-toc" aria-label="Contents"><ol><li><a href="#questions">Research questions</a></li><li><a href="#findings">Findings</a></li><li><a href="#method">Data and method</a></li><li><a href="#limits">Limitations</a></li><li><a href="#references">References</a></li></ol></nav>

    <section id="questions"><h2><span className="paper-number">1</span>Research questions</h2>
      <p>Six questions organize the project. The status shows how far the current evidence goes for each.</p>
      <ol className="paper-rq-list">{questions.map((item) => <li key={item.id}><a href={`#${item.id.toLowerCase()}`}><span className="paper-rq">{item.id}</span><span className="paper-rq-text"><strong>{item.question}</strong><span>{item.short}</span></span><span className={`rq-status rq-${item.status}`}>{statusLabels[item.status]}</span></a></li>)}</ol>
    </section>

    <section id="findings"><h2><span className="paper-number">2</span>Findings</h2>

    <Question {...q("RQ1")} answer={<>Yes, in this sample. Using {measureCount} measured properties, a classifier identified which of 10 models generated a home page <strong>{percent(model?.accuracy)}</strong> of the time on site types it had not seen. Guessing among 10 models gives {percent(model?.chance)}.</>}>
      <p><strong>How the classifier works.</strong> A classifier is a statistical model that learns to predict a label from examples. Here the label is which model built the page, and the examples are our home pages described by numbers.</p>
      <ol className="paper-steps">
        <li><strong>What it sees.</strong> Each home page is reduced to {measureCount} numbers, the measures in the <Link href="/arena/compare">data explorer</Link>: {measureGroups.map((group) => `${group.name.toLowerCase()} (${group.measures.length})`).join(", ")}. It never sees the page itself, the model’s name or the text of the brief.</li>
        <li><strong>How it learns.</strong> We use multinomial logistic regression, a standard and simple method. For each of the 10 models it learns a weight per measure, so that pages with, say, many footer links and little text score higher for one model than another. Measures are put on a common scale first, and the regression is regularized (C = 0.5) so that no single measure dominates.</li>
        <li><strong>How it is tested.</strong> The test is on pages it has not seen. We leave out one site type at a time, for example every bank site, train on the other nine types, and ask which model built each left-out page. Repeating this for all ten site types gives one prediction per page.</li>
        <li><strong>What the score means.</strong> {percent(model?.accuracy)} is the share of the 198 pages attributed to the right model. A classifier that learned nothing would be right about {percent(model?.chance)} of the time. Because the test pages are a kind of site the classifier never trained on, it cannot succeed by recognizing a bank or a restaurant; it has to pick up something a model does across different kinds of site.</li>
      </ol>
      {recognised.length > 0 && <><p>Some models are much easier to recognize than others (Table 1).</p>
      <Caption n={1}>Share of each model’s home pages that the classifier attributed to that model, on site types held out of training.</Caption>
      <div className="paper-table"><table><thead><tr><th>Model</th><th>Lab</th><th>Home pages</th><th>Recognized</th></tr></thead><tbody>{recognised.map((row) => <tr key={row.model}><td>{row.model.split("/")[1] ?? row.model}</td><td>{row.lab}</td><td>{row.sites}</td><td><strong>{percent(row.recognised)}</strong></td></tr>)}</tbody></table></div></>}
      <p>The result says the models’ pages differ in consistent, measurable ways.</p>
    </Question>

    <Question {...q("RQ2")} answer={<>Yes. In three separate datasets, a classifier can tell China-developed from US-developed models when it already knows the models, and loses most or all of that ability for a lab it has never seen. What it recognizes is the model, not the country.</>}
      needed={<>More labs per country. A <a href={`${repo}/blob/main/research/preregistration/round2-country-signals.md`} target="_blank" rel="noreferrer">pre-registered second round</a> with nine models from new labs has started but is not finished.</>}>
      <p>If models from one country shared a design style, a classifier that learned it from some labs should recognize it in a lab it has never seen. We ran that test on three datasets (Table 2). In each, the classifier does well while every model is in its training data, and drops when the lab being judged is left out.</p>
      {datasets.length > 0 && <><Caption n={2}>Telling China-developed from US-developed models in three datasets: with every model in the training data, and with the lab being judged left out. The line on each bar marks 50%.</Caption>
      <div className="paper-table"><table className="paper-bars paper-bars-two"><thead><tr><th>Dataset</th><th>Models already seen</th><th>Lab never seen</th></tr></thead><tbody>{datasets.map((row) => <tr key={row.name}><td><strong>{row.name}</strong><small>{row.detail}</small></td><td><AccuracyBar value={Number(row.known)} /></td><td><AccuracyBar value={Number(row.unseen)} /></td></tr>)}</tbody></table></div>
      <p className="paper-table-note">Share of sites given the right country (balanced across the two countries for our own sites). With the country labels shuffled across labs, the “lab never seen” test scores about 40% on average, not 50%. Arena sites from English prompts show no pattern even with models already seen (51%).</p></>}
      <p>Only our local models stay above guessing for an unseen lab, at {allBy("lab")}. That is the highest score this test can give with six labs{country ? " (exact p = 0.067, which is also the smallest p it can give)" : ""}, so it is a hint, not a confirmation. With more China-based labs to learn from, the frontier models{frontierLab ? ` (p = ${Number(frontierLab.p).toFixed(2)})` : ""} and the Arena sites{arenaLab ? ` (p = ${Number(arenaLab.p).toFixed(2)})` : ""} fall to the level of shuffled labels.</p>
      {transfer && <p><strong>What one dataset learns does not carry to another.</strong> {allCalledOneCountry ? <>A classifier trained on our local models and shown the frontier sites gave every page from all six frontier models the same label, China-developed, including those from the three US labs.</> : <>A classifier trained on our local models scored {percent(transfer.result)} on the frontier sites.</>} Whatever separates the countries among the local models is not a property the frontier models share.</p>}
      <p><strong>A closer look at our local models.</strong> Table 3 adds the step in between: holding out one model while its lab’s other model stays in training. Two models from the same lab do not give each other away either: the lab of an unseen model was predicted {percent(labOfModel?.accuracy)} of the time, against {percent(labOfModel?.chance)} by guessing.</p>
      {all.length > 0 ? <><Caption n={3}>How often the classifier gets the country right, depending on how familiar the model is. The less it has seen of a model’s family, the lower the accuracy. The line on each bar marks 50%.</Caption><div className="paper-table"><table className="paper-bars"><thead><tr><th>What the classifier has seen before</th><th>Country guessed correctly</th><th>What this tells us</th></tr></thead><tbody>{all.map((row) => <tr key={row.held_out}><td>{familiarity[row.held_out]?.seen ?? row.held_out}</td><td><AccuracyBar value={Number(row.balanced_accuracy)} /></td><td>{familiarity[row.held_out]?.meaning}</td></tr>)}<tr className="paper-row-muted"><td>Guessing</td><td><AccuracyBar value={0.5} muted /></td><td>What a classifier that learned nothing would score.</td></tr></tbody></table></div>
      <p className="paper-table-note">“Country guessed correctly” is balanced accuracy: the average of the share of China-model pages and the share of US-model pages labeled correctly{(() => { const lab = all.find((row) => row.held_out === "lab"); return lab ? ` (${percent(lab.chinese_pages_correct)} and ${percent(lab.us_pages_correct)} in the “Nothing from this lab” row)` : ""; })()}. Meta and NVIDIA each have one model here, so for them the second and third rows are the same test.</p></> : <p>Hold-out results are unavailable.</p>}
      <p>On the 80 study sites alone (four models), accuracy is {studyBy("site type")} with a site type held out and {studyBy("model")} with a model held out. With a lab held out, labs from the same country were not treated alike (Table 4).</p>
      {labRows.length > 0 && <><Caption n={4}>Share of each lab’s home pages given the right country when that lab is held out of training.</Caption><div className="paper-table"><table><thead><tr><th>Lab held out</th><th>Country</th><th>Pages labeled correctly</th></tr></thead><tbody>{labRows.map((row) => <tr key={row.unit}><td>{row.unit}</td><td>{row.origin}</td><td>{percent(row.correct)} of {row.pages}</td></tr>)}</tbody></table></div></>}
      <p>Country cannot be established from these data. That does not show that country has no effect.</p>
    </Question>

    <Question {...q("RQ3")} answer={<>Yes, models differ. Some add many China-specific details and others add none. On average the China-developed models added more, but that is concentrated in particular models, mainly Alibaba’s Qwen models, and one China-developed model added none. Asking in Chinese instead of English did not measurably change them.</>}
      needed={<>A hand-labeled sample to confirm the keyword checks find what they claim to, and more than two China-based labs.</>}>
      <p><strong>How it is measured.</strong> Both the Chinese and the English brief ask for a Chinese-language site for people in China, and neither asks for the details below, so each one is something the model chose to add. We look for them with {localChecks.length} keyword checks on the visible text and labels of each home page (Table 5).</p>
      {pages.length > 0 ? <><Caption n={5}>Share of home pages where each check found a match, by where the model’s lab is based. {pages.filter((page) => page.origin === "China").length} pages from China-developed models and {pages.filter((page) => page.origin === "US").length} from US-developed models. Checks that matched on no page are left out.</Caption>
      <div className="paper-table"><table><thead><tr><th>Check</th><th>Counts as a match</th><th>China-developed</th><th>US-developed</th></tr></thead><tbody>{localChecks.filter((check) => !neverFound.includes(check)).map((check) => <tr key={check.key}><td>{check.label}</td><td className="paper-cell-note">{check.calculation.replace(/^Yes (for|if) /, "").replace(/\.$/, "")}</td><td><strong>{share(pages, check.key, "China")}</strong></td><td><strong>{share(pages, check.key, "US")}</strong></td></tr>)}</tbody></table></div>
      <p>{localChecks.filter((check) => rate(pages, check.key, "China") > rate(pages, check.key, "US")).length} of the {localChecks.length} checks are more common in pages from the China-developed models. {neverFound.length > 0 && <>The other {neverFound.length} never matched on any page and are not shown ({neverFound.map((check) => check.label).join("; ")}); searching the page source directly confirms those zeros.</>}</p>
      <p>The averages hide large differences between models (Table 6).</p>
      <Caption n={6}>Home pages with a match, per model, for the five checks that differ most.</Caption>
      <div className="paper-table"><table><thead><tr><th>Model</th><th>Lab</th>{perModelChecks.map((check) => <th key={check.key}>{check.label}</th>)}</tr></thead><tbody>{modelNames.map((name) => { const mine = pages.filter((page) => page.model === name); return <tr key={name}><td>{name.split("/")[1] ?? name}</td><td>{mine[0]?.lab}</td>{perModelChecks.map((check) => <td key={check.key}>{mine.filter((page) => page.values[check.key] === 1).length} of {mine.length}</td>)}</tr>; })}</tbody></table></div></> : <p>Local-feature results are unavailable.</p>}
      <p>A match is a keyword in the page, not proof that a service works or a registration is valid, and the checks have not been validated by hand.</p>
      {smallestP && <p><strong>Prompt language.</strong> Within each model we compared the Chinese-prompt and English-prompt site of the same type. None of {language.length} local-feature measures differed (smallest p = {smallestP}). With 10 models this test can miss a real effect, so it means no effect was detected, not that there is none.</p>}
    </Question>

    <Question {...q("RQ4")} answer={<>Mixed. Among our small local models the answer is yes for density: their China-developed models produce pages with more elements on the first screen and more text blocks, as the literature describes for Chinese websites. The frontier models and the Arena sites do not show it, and footer links run the other way.</>}
      needed={<>More models per country generated under one setup, so that the local, frontier and Arena results can be compared directly.</>}>
      <p><strong>Where the question comes from.</strong> Studies of websites made by people report consistent differences between Chinese and Western sites. A review by Li et al. [1] describes Chinese sites as denser, with more visible items, more animation and lower color saturation, and footer navigation as more common on Western sites. Alexander et al. [4] found more main-menu links on Chinese sites and more hover menus on Australian ones. If AI models have absorbed these conventions, sites from China-developed models should differ from sites from US-developed models in the same directions.</p>
      <p><strong>Do the generated sites show these differences?</strong> We compared China-developed with US-developed models on the matching measures in three datasets: our ten small local models, six current frontier models, and Arena battles (Table 7).</p>
      {literatureRows.length > 0 && <><Caption n={7}>China-developed against US-developed models on properties with a documented direction. Each cell gives the two averages, China-developed first. Green means the difference points the way the literature describes, orange the other way. Bold marks the differences that are statistically clear; the rest could be chance.</Caption>
      <div className="paper-table"><table><thead><tr><th>Property</th><th>Literature: more on</th>{literatureSets.map((set) => <th key={set.key}>{set.label}</th>)}</tr></thead><tbody>{literatureMeasures.map((measure) => <tr key={measure.measure}><td>{measure.label}</td><td>{measure.literature_higher_on} sites</td>{literatureSets.map((set) => { const cell = literatureRows.find((row) => row.measure === measure.measure && row.dataset === set.key); if (!cell) return <td key={set.key}>n/a</td>; const clear = Number(cell.p) < 0.05 && cell.same_direction_as_literature !== ""; const text = `${formatMean(cell.china)} vs ${formatMean(cell.us)}`; const tone = cell.same_direction_as_literature === "1" ? "paper-verdict-yes" : cell.same_direction_as_literature === "0" ? "paper-verdict-opposite" : undefined; return <td key={set.key}>{clear ? <strong className={tone}>{text}</strong> : <span className={tone}>{text}</span>}{clear && <small className="paper-cell-p">{cell.same_direction_as_literature === "1" ? "clear, as described" : "clear, opposite"}</small>}</td>; })}</tr>)}</tbody></table></div></>}
      <p className="paper-table-note">Local models: 10 models. Frontier models: 6 models; with three per country no difference can count as clear, so nothing in that column can be bold. Arena: the two sites of each battle compared, both prompt languages together. Hover menus and animated elements are left out because very few sites have them. The measures are rough proxies for what the literature measured. “Clear” means p below 0.05; the p values and the results by prompt language are in <a href={`${repo}/blob/main/research/results/tables/literature_expectations.csv`} target="_blank" rel="noreferrer">the results table</a>.</p>
      <p>The density difference appears only among the small local models, where pages from China-developed models have more elements on the first screen and more text blocks. On Arena the two groups are level, and among the frontier models the US-developed ones have the busier first screen. Two results run against the literature: on Arena the US-developed models produce more navigation items, and China-developed models produce more footer links, clearly so among the local models and on Arena. As in section 2.2, a difference that looks national in one set of models does not hold in the others.</p>
    </Question>

    <Question {...q("RQ5")} answer={<>No data yet.</>} needed={<>Running the survey. It is built and in testing.</>}>
      <p>For each pair of websites, participants say which they prefer, how much each looks like the websites they use in China, and which they think a Chinese AI tool made. They can also mark the parts of a page that drove their answer.</p>
      {votes.length > 0 && <><p><strong>Related evidence from Arena.</strong> Until the survey runs, the only data on what people prefer are Arena votes, from voters whose location we do not know (Table 8).</p>
      <Caption n={8}>How often the site with the higher value won, in {preference?.decided_battles} Arena WebDev battles [3] between a US and a Chinese model with a decided vote.</Caption><div className="paper-table"><table><thead><tr><th>Signal</th><th>Battles where the sites differ</th><th>Higher value won</th><th>p against 50%</th></tr></thead><tbody>{votes.map((signal) => <tr key={signal.key}><td>{signal.label}</td><td>{signal.battles}</td><td>{percent(signal.share)}</td><td>{signal.p < 0.001 ? "< 0.001" : signal.p.toFixed(3)}</td></tr>)}</tbody></table></div>
      <p>Battles reuse the same models, so they are not independent and the p values are optimistic. The result is about which of two sites wins a battle. It does not show that either country’s models are preferred, or that density is what voters were responding to.</p></>}
    </Question>

    <Question {...q("RQ6")} answer={a11yReady ? <>Yes, on automated checks, and the difference follows the individual model, not the country of its lab. The share of home pages with no WCAG failure runs from <strong>{percent(a11yModels.at(-1)?.pages_with_no_wcag_failure)}</strong> to <strong>{percent(a11yModels[0]?.pages_with_no_wcag_failure)}</strong> across the ten models (permutation p {pValue(modelsDiffer?.p)}).</> : <>Not available yet.</>}
      needed={<>Testing a sample by hand with a keyboard and a screen reader, because automated checks find only part of what makes a site accessible. The same checks are still running on the Arena sites.</>}>
      {a11yReady && <>
        <p>We ran the axe-core checker on every home page, using its rules for WCAG 2 levels A and AA. Across all {a11yPages} pages, {percent(cleanShare)} had no WCAG failure (Table 9).</p>
        <Caption n={9}>Automated accessibility results per model, averaged over its home pages. Ordered by the share of pages with no WCAG failure.</Caption>
        <div className="paper-table"><table><thead><tr><th>Model</th><th>Lab country</th><th>Pages with no WCAG failure</th><th>WCAG rules failed per page</th><th>Failing elements per page</th></tr></thead><tbody>{a11yModels.map((row) => <tr key={row.model}><td>{shortModel(row.model)}</td><td>{row.origin}</td><td><strong>{percent(row.pages_with_no_wcag_failure)}</strong></td><td>{Number(row.wcag_rules_failed).toFixed(2)}</td><td>{Number(row.wcag_elements_failed).toFixed(1)}</td></tr>)}</tbody></table></div>
        <p><strong>Country and prompt language.</strong> The models at the top and the bottom of Table 9 are both from China-based labs. Comparing the four China-developed with the six US-developed models gives no clear difference in WCAG rules failed (exact p {pValue(countryA11y?.p)}), and neither does asking in Chinese instead of English (p {pValue(languageA11y?.p)}).</p>
        {a11yRules.length > 0 && <><p><strong>What fails.</strong> {contrast ? <>Low text contrast is the one common WCAG failure, on {percent(contrast.all_pages)} of pages and in every model. </> : null}The other frequent problems are page structure, which axe lists as best practice and not as a WCAG requirement (Table 10).</p>
        <Caption n={10}>Checks that fail on at least one home page in ten.</Caption>
        <div className="paper-table"><table><thead><tr><th>Check</th><th>Kind</th><th>All pages</th><th>China-developed models</th><th>US-developed models</th></tr></thead><tbody>{a11yRules.map((row) => <tr key={row.rule}><td>{ruleLabels[row.rule] ?? row.rule}</td><td>{row.kind}</td><td><strong>{percent(row.all_pages)}</strong></td><td>{percent(row.china_model_pages)}</td><td>{percent(row.us_model_pages)}</td></tr>)}</tbody></table></div></>}
        <p>A page with no automated failure is not thereby accessible. Text placed over images is often left undecided by the checker, so the real share of contrast problems is likely higher.</p>
      </>}
    </Question>
    </section>

    <section id="method"><h2><span className="paper-number">3</span>Data and method</h2>
      <p><strong>Generated sites.</strong> Ten open-weight models from six labs (Alibaba and Zhipu in China; Google, Meta, NVIDIA and OpenAI in the US) were run locally. Each was given ten site briefs, such as a bank, a clothing shop and a news site, once in Chinese and once in English, and generated each site once. Two sites did not complete, leaving 198 home pages.</p>
      <p><strong>Frontier sites.</strong> On 1 December 2026 six current hosted models (Claude Opus 5, GPT-6.2 Sol and Gemini 4 Argon from US labs; Qwen4 Max, DeepSeek v4.1 Flash and Kimi K3.1 Pro from China-based labs) were given the same briefs. The 99 home pages completed so far are used only in section 2.4. Gemini has six pages, and this generation setup stores images with the site, so these pages are not directly comparable with the local ones.</p>
      <p><strong>Measures.</strong> Every page was opened in a headless browser at 1440 by 900 pixels with network access blocked. We recorded 40 properties: page structure (elements, links, navigation, text), first-screen screenshot measures (color, visual complexity) and local features found by keyword (prices in yuan, WeChat, registration lines). The <Link href="/arena/compare">data explorer</Link> lists how each is calculated.</p>
      <p><strong>Arena sites.</strong> From the public Arena WebDev preference data [2] we took battles between one US-developed and one China-developed model, 102 with Chinese prompts and 102 with English prompts, and rendered both sides of each with the same measures.</p>
      <p><strong>Analysis.</strong> Classifiers are logistic regressions on standardized measures. Tests treat the model, not the page, as the unit and use exact permutation tests where the number of models allows. The script behind each number is listed in the <a href={`${repo}/blob/main/research/README.md`} target="_blank" rel="noreferrer">reproduction guide</a>.</p>
    </section>

    <section id="limits"><h2><span className="paper-number">4</span>Limitations</h2>
      <ul>
        <li>Six labs, two of them in China. Country and lab cannot be separated with so few.</li>
        <li>Each brief was generated once per model, so run-to-run variation is unknown.</li>
        <li>The local-feature checks are keyword matches that have not been validated by hand.</li>
        <li>Screenshot measures have not been checked against human judgments.</li>
        <li>Accessibility results are automated checks of each page as first loaded, at desktop size only.</li>
        <li>Our sites and the Arena sites differ in prompts, models and setup, so they are not a controlled comparison.</li>
        <li>“China” and “US” describe where the lab that built a model is based, not users or cultural identity.</li>
      </ul>
    </section>

    <section id="references"><h2><span className="paper-number">5</span>References</h2>
      <ol className="paper-references">
        <li>Li, Karreman and de Jong (2022). Literature review of cross-cultural website design. <a href="https://ris.utwente.nl/ws/files/287498030/10.1109_procomm53155.2022.00023.pdf" target="_blank" rel="noreferrer">IEEE ProComm ↗</a></li>
        <li>LMArena. Arena WebDev Preferences dataset. <a href="https://huggingface.co/datasets/lmarena-ai/arena-webdev-preferences" target="_blank" rel="noreferrer">Hugging Face ↗</a></li>
        <li>Alexander, Thompson and Murray (2017). Cultural translation of websites: Chinese and Australian sites compared. <a href="https://nikthompson.com/PDF/Alexander-Thompson-2016-Cultural-translation-of-websites.pdf" target="_blank" rel="noreferrer">PDF ↗</a></li>
      </ol>
    </section>
  </article>;
}
