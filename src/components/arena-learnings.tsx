import type { ReactNode } from "react";
import type { ArenaPreferenceData } from "@/components/arena-preference";
import type { SignalPage } from "@/components/country-signal-plots";

type StudyHome = { set: string; is_home: number; origin: string; text_blocks?: number | null };
type Props = { pages: SignalPage[]; study: StudyHome[]; tests: string; holdout: string; holdoutUnits: string; promptLanguage: string; preference: ArenaPreferenceData | null };
type Status = "supported" | "not-supported" | "partly" | "first" | "untested" | "running";

const statusLabels: Record<Status, string> = { supported: "Supported in this sample", "not-supported": "Not supported so far", partly: "Partly answered", first: "First evidence", untested: "Not tested yet", running: "In progress" };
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
function feature(pages: SignalPage[], key: string, origin: SignalPage["origin"]) {
  const values = pages.filter((page) => page.origin === origin).map((page) => page.values[key]).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!values.length) return "Unavailable";
  const count = values.filter((value) => value === 1).length;
  return `${Math.round(count / values.length * 100)}% (${count} of ${values.length})`;
}
function textBlocks(study: StudyHome[], origin: string) {
  const values = study.filter((page) => page.is_home && page.set === "spark" && page.origin === origin).map((page) => page.text_blocks).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(0) : "Unavailable";
}
const heldOutLabels: Record<string, string> = { "site type": "A site type (every model is still in training)", model: "A whole model", lab: "A whole lab" };

function Question({ id, status, question, answer, needed, children }: { id: string; status: Status; question: string; answer: ReactNode; needed: ReactNode; children?: ReactNode }) {
  return <article className="learning-section rq-section" id={id.toLowerCase()}><div className="learning-number">{id}</div><div>
    <span className={`rq-status rq-${status}`}>{statusLabels[status]}</span><h2>{question}</h2>
    <p className="rq-answer"><strong>Answer so far.</strong> {answer}</p>
    {children}
    <p className="rq-needed"><strong>What would settle it.</strong> {needed}</p>
  </div></article>;
}

export function ArenaLearnings({ pages, study, tests, holdout, holdoutUnits, promptLanguage, preference }: Props) {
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
  const clearVotes = votes.filter((signal) => signal.p < 0.05);

  const questions: { id: string; status: Status; question: string; short: ReactNode }[] = [
    { id: "RQ1", status: "supported", question: "Do AI models leave a recognizable design signature in the websites they generate?", short: <>Yes: the right model out of 10 was picked {percent(model?.accuracy)} of the time (guessing is {percent(model?.chance)}).</> },
    { id: "RQ2", status: "not-supported", question: "Is that signature shared by models from the same lab or country, or is it specific to each model?", short: <>Mostly specific to each model: country accuracy falls to {allBy("lab")} for a lab the classifier has not seen.</> },
    { id: "RQ3", status: "partly", question: "Do models differ in how much they localize a site for a Chinese audience, and does the prompt language change that?", short: <>China-developed models added more local details; the prompt language made no detectable difference.</> },
    { id: "RQ4", status: "first", question: "Which measurable design properties go with the site people prefer?", short: <>In Arena votes, busier first screens and longer pages won more often. Our own survey has not run.</> },
    { id: "RQ5", status: "untested", question: "Can people in China tell which sites came from Chinese-developed models, and do those sites feel more familiar?", short: <>No data yet. This is what the survey is for.</> },
    { id: "RQ6", status: "running", question: "Do models differ in the accessibility of the sites they generate?", short: <>Automated checks are running on our sites and the Arena sites.</> },
  ];
  const q = (id: string) => questions.find((item) => item.id === id)!;

  return <div className="learnings">
    <div className="arena-compare-notice">Exploratory findings, not conclusions about people or all AI models. The studies use different prompts, samples and generation setups. Keyword checks and screenshot measurements still need validation.</div>

    <section className="rq-overview" aria-labelledby="rq-overview-heading"><h2 id="rq-overview-heading">Our research questions and where each stands</h2>
      <ol>{questions.map((item) => <li key={item.id}><a href={`#${item.id.toLowerCase()}`}><span className="rq-id">{item.id}</span><span className="rq-question">{item.question}</span><span className={`rq-status rq-${item.status}`}>{statusLabels[item.status]}</span><span className="rq-short">{item.short}</span></a></li>)}</ol>
      <small>198 home pages from 10 local models and 6 labs, plus 406 sites from Arena WebDev battles. Each number below is produced by a script in the repository.</small>
    </section>

    <Question {...q("RQ1")} answer={<>Yes, in this sample. Using 40 measured properties, a classifier identified which of 10 models generated a home page <strong>{percent(model?.accuracy)}</strong> of the time on site types it had not seen. Guessing among 10 models gives {percent(model?.chance)}.</>}
      needed={<>Several generations per model and brief, to show the signature is stable and not an accident of one run. Each brief was generated once.</>}>
      <p>The result suggests model-specific patterns. It does not tell us which design features cause them.</p>
    </Question>

    <Question {...q("RQ2")} answer={<>So far it looks specific to each model. The lab of an unseen model was predicted {percent(labOfModel?.accuracy)} of the time (guessing is {percent(labOfModel?.chance)}), and telling China from the US gets close to guessing when the model or lab is new.</>}
      needed={<>More labs per country. A <a href="https://github.com/scottyUX/does-it-feel-like-home/blob/main/research/preregistration/round2-country-signals.md" target="_blank" rel="noreferrer">pre-registered round 2 ↗</a> with nine models from new labs has started but is not finished.</>}>
      <p>We scored the same China-versus-US classifier three ways on our 198 home pages. When every model is in the training data, recognizing a model is enough to get its country right. Holding out a whole model or lab removes that shortcut.</p>
      {all.length > 0 ? <div className="learning-table-wrap"><table><thead><tr><th>Held out of training</th><th>Balanced accuracy</th><th>China-model pages correct</th><th>US-model pages correct</th></tr></thead><tbody>{all.map((row) => <tr key={row.held_out}><td>{heldOutLabels[row.held_out] ?? row.held_out}</td><td><strong>{percent(row.balanced_accuracy)}</strong></td><td>{percent(row.chinese_pages_correct)}</td><td>{percent(row.us_pages_correct)}</td></tr>)}</tbody></table></div> : <p>Hold-out results are unavailable.</p>}
      <p className="learning-note">Balanced accuracy is the average of the two right-hand columns; 50% is guessing. On the 80 study sites alone (four models), accuracy is {studyBy("site type")} with a site type held out and {studyBy("model")} with a model held out.</p>
      {labRows.length > 0 && <><p>With a lab held out, labs from the same country were not treated alike:</p><div className="learning-table-wrap"><table><thead><tr><th>Lab held out</th><th>Country</th><th>Its pages labeled correctly</th></tr></thead><tbody>{labRows.map((row) => <tr key={row.unit}><td>{row.unit}</td><td>{row.origin}</td><td>{percent(row.correct)} of {row.pages}</td></tr>)}</tbody></table></div></>}
      <p>The lab hold-out result is <strong>{percent(country?.accuracy)} balanced accuracy</strong>{country ? ", exact permutation p = 0.067. With six labs and two of them in China there are only 15 ways to assign the countries, so 0.067 is the smallest p this test can give" : ""}. The same pattern appears on Arena sites, where the country of an unseen lab was predicted no better than a shuffled baseline.</p>
      <p>This shows that country cannot be established from these data. It does not show that country has no effect.</p>
    </Question>

    <Question {...q("RQ3")} answer={<>Partly. The automatic text checks found China-specific details more often in sites from the China-developed models. Asking in Chinese instead of English did not measurably change them.</>}
      needed={<>A hand-labeled sample to confirm the keyword checks find what they claim to, and more than two China-based labs.</>}>
      {pages.length > 0 ? <div className="learning-table-wrap"><table><thead><tr><th>Detected text</th><th>China-developed models</th><th>US-developed models</th></tr></thead><tbody>{([["icp_record", "Registration-record reference"], ["wechat", "WeChat reference"], ["customer_service", "Customer-service reference"]] as const).map(([key, label]) => <tr key={key}><td>{label}</td><td>{feature(pages, key, "China")}</td><td>{feature(pages, key, "US")}</td></tr>)}</tbody></table></div> : <p>Local-feature results are unavailable.</p>}
      <p className="learning-note">Site-weighted counts over 198 home pages; four China-developed models from two labs. These are keyword matches, not proof that a service works or a registration is valid.</p>
      {smallestP && <p><strong>Prompt language.</strong> Within each model we compared the Chinese-prompt and English-prompt site of the same type. None of {language.length} local-feature measures differed (smallest p = {smallestP}). With 10 models this test can miss a real effect, so it means no effect was detected, not that there is none.</p>}
      <p><strong>Text density.</strong> In the four-model study set, the China-developed models averaged {textBlocks(study, "China")} text blocks per home page and the US-developed models {textBlocks(study, "US")}. This resembles the item-rich layouts in <a href="https://ris.utwente.nl/ws/files/287498030/10.1109_procomm53155.2022.00023.pdf" target="_blank" rel="noreferrer">Li and colleagues’ review ↗</a>, but the two China-developed models are from one lab and our text-block count is a different measure.</p>
    </Question>

    <Question {...q("RQ4")} answer={votes.length ? <>First evidence from Arena votes only. {clearVotes.length ? <>The site with the higher value won more often for: {clearVotes.map((signal) => signal.label.toLowerCase()).join(", ")}.</> : <>No signal clearly predicted the winner.</>}</> : <>Arena vote results are unavailable.</>}
      needed={<>Our own survey, where participants in China compare pairs of our generated sites. Arena voters choose their own prompts and we do not know where they are.</>}>
      {votes.length > 0 && <><div className="learning-table-wrap"><table><thead><tr><th>Signal</th><th>Battles where the two sites differ</th><th>Site with the higher value won</th><th>p against 50%</th></tr></thead><tbody>{votes.map((signal) => <tr key={signal.key}><td>{signal.label}</td><td>{signal.battles}</td><td>{percent(signal.share)}</td><td>{signal.p < 0.001 ? "< 0.001" : signal.p.toFixed(3)}</td></tr>)}</tbody></table></div>
      <p className="learning-note">{preference?.decided_battles} Arena WebDev battles between a US and a Chinese model with a decided vote. Battles reuse the same models, so they are not independent and the p values are optimistic. The five signals were chosen on our own sites, not on Arena.</p></>}
    </Question>

    <Question {...q("RQ5")} answer={<>No data yet.</>} needed={<>Running the survey. It is built and in testing.</>}>
      <p>For each pair of websites, participants say which they prefer, how much each looks like the websites they use in China, and which they think a Chinese AI tool made. They can also mark the parts of a page that drove their answer.</p>
    </Question>

    <Question {...q("RQ6")} answer={<>Not available yet.</>} needed={<>Automated checks find only part of what makes a site accessible, so a sample would also need testing by hand with a keyboard and a screen reader.</>}>
      <p>We are running the axe-core WCAG A and AA checks on every home page of our own sites and on the Arena sites, and will compare models, labs and prompt languages the same way as above.</p>
    </Question>

    <section className="rq-open" aria-labelledby="rq-open-heading"><h2 id="rq-open-heading">Questions we cannot answer with these data</h2>
      <p><strong>Are AI-generated designs becoming more alike?</strong> <a href="https://arxiv.org/abs/2609.38183" target="_blank" rel="noreferrer">Boussioux and colleagues ↗</a> found visual concentration among 73 websites made with one tool. Our similarity scores compare one snapshot of screenshots, so they cannot show a change over time.</p>
      <p><strong>Does the starting setup change how much models differ?</strong> Our sites are plain HTML, CSS and JavaScript; Arena sites start from a React template. Models, prompts and tasks differ too, so the effect of the setup cannot be separated. A follow-up could run the same models and prompts in both setups.</p>
    </section>
    <p className="learning-source">Sources: <a href="/arena/compare">our generated-site measures</a>, <a href="/arena/compare?data=arena">Arena measures and votes</a>, <a href="/arena/compare?data=comparison">the dataset and similarity comparison</a>, and <a href="https://github.com/scottyUX/does-it-feel-like-home/blob/main/research/README.md" target="_blank" rel="noreferrer">the script behind each number ↗</a>.</p>
  </div>;
}
