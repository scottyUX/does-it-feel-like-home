import type { SignalPage } from "@/components/country-signal-plots";

type StudyHome = { set: string; is_home: number; origin: string; text_blocks?: number | null };
type Props = { pages: SignalPage[]; study: StudyHome[]; tests: string; holdout: string; holdoutUnits: string };

function testAccuracy(csv: string, prefix: string) {
  const line = csv.split(/\r?\n/).find((row) => row.startsWith(prefix));
  const value = line ? Number(line.split(",")[1]) : NaN;
  return Number.isFinite(value) ? `${(value * 100).toFixed(0)}%` : "Unavailable";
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

const percent = (value: string | undefined) => { const number = Number(value); return value && Number.isFinite(number) ? `${Math.round(Number((number * 100).toFixed(6)))}%` : "Unavailable"; };
// Rows of a CSV whose first columns contain no commas (as written by own_sites_holdout.py).
function csvRows(csv: string) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (!header) return [];
  const keys = header.split(",");
  return lines.map((line) => Object.fromEntries(line.split(",").map((cell, index) => [keys[index], cell])) as Record<string, string>);
}
const heldOutLabels: Record<string, string> = { "site type": "A site type (every model is still in training)", model: "A whole model", lab: "A whole lab" };

export function ArenaLearnings({ pages, study, tests, holdout, holdoutUnits }: Props) {
  const all = csvRows(holdout).filter((row) => row.sites_used.startsWith("All"));
  const studyOnly = csvRows(holdout).filter((row) => row.sites_used.startsWith("Study"));
  const studyBy = (heldOut: string) => percent(studyOnly.find((row) => row.held_out === heldOut)?.balanced_accuracy);
  const labRows = csvRows(holdoutUnits).filter((row) => row.sites_used.startsWith("All") && row.held_out === "lab").sort((a, b) => a.origin.localeCompare(b.origin) || Number(b.correct) - Number(a.correct));
  const model = testAccuracy(tests, "Which of 10 models");
  const country = testAccuracy(tests, "Country of an unseen lab");
  const locationAvailable = pages.length > 0;
  const hasCountryTest = tests.split(/\r?\n/).some((line) => line.startsWith("Country of an unseen lab"));
  return <div className="learnings">
    <div className="arena-compare-notice">Exploratory findings, not conclusions about people or all AI models. The studies use different prompts, samples and generation setups. Keyword checks and screenshot measurements still need validation.</div>
    <article className="learning-feature"><span>MODEL IDENTITY</span><h2>Individual models leave recognizable traces</h2><p>Using 40 measured properties, a classifier identified which of 10 models generated a home page <strong>{model}</strong> of the time on held-out site types. Uniform random guessing among 10 models is 10%.</p><p>The result suggests model-specific patterns in this sample. It does not tell us which design features cause them, or establish that every model has a stable visual style.</p><small>198 home pages · 10 models · 6 labs · model identity measured on unseen site types.</small></article>
    <article className="learning-section"><div className="learning-number">01</div><div><span>DEVELOPER LOCATION</span><h2>Telling China from the US gets close to guessing when the model or lab is new</h2><p>We scored the same China-versus-US classifier three ways on our 198 home pages. When every model is in the training data, recognizing a model is enough to get its country right. Holding out a whole model or lab removes that shortcut.</p>
      {all.length > 0 ? <div className="learning-table-wrap"><table><thead><tr><th>Held out of training</th><th>Balanced accuracy</th><th>China-model pages correct</th><th>US-model pages correct</th></tr></thead><tbody>{all.map((row) => <tr key={row.held_out}><td>{heldOutLabels[row.held_out] ?? row.held_out}</td><td><strong>{percent(row.balanced_accuracy)}</strong></td><td>{percent(row.chinese_pages_correct)}</td><td>{percent(row.us_pages_correct)}</td></tr>)}</tbody></table></div> : <p>Hold-out results are unavailable.</p>}
      <p className="learning-note">Balanced accuracy is the average of the two right-hand columns; 50% is guessing. On the 80 study sites alone (four models), accuracy is {studyBy("site type")} with a site type held out and {studyBy("model")} with a model held out.</p>
      {labRows.length > 0 && <><p>With a lab held out, labs from the same country were not treated alike:</p><div className="learning-table-wrap"><table><thead><tr><th>Lab held out</th><th>Country</th><th>Its pages labeled correctly</th></tr></thead><tbody>{labRows.map((row) => <tr key={row.unit}><td>{row.unit}</td><td>{row.origin}</td><td>{percent(row.correct)} of {row.pages}</td></tr>)}</tbody></table></div></>}
      <p>The lab hold-out result is <strong>{country} balanced accuracy</strong>{hasCountryTest ? ", exact permutation p = 0.067. With six labs and two of them in China there are only 15 ways to assign the countries, so 0.067 is the smallest p this test can give" : ""}. The same pattern appears on Arena sites, where the country of an unseen lab was predicted no better than a shuffled baseline.</p><p>Only six labs were tested, including two China-based labs. This shows that country cannot be established from these data. It does not show that country has no effect.</p></div></article>
    <article className="learning-section"><div className="learning-number">02</div><div><span>LOCAL FEATURES</span><h2>Some models included more China-specific details</h2><p>Across our 198 measured home pages, the automatic text checks found these references more often in outputs from the selected China-based labs. These are site-weighted counts; prompts requested Chinese-language websites.</p>
      {locationAvailable ? <div className="learning-table-wrap"><table><thead><tr><th>Detected text</th><th>China-developed models</th><th>US-developed models</th></tr></thead><tbody>{([["icp_record", "Registration-record reference"], ["wechat", "WeChat reference"], ["customer_service", "Customer-service reference"]] as const).map(([key, label]) => <tr key={key}><td>{label}</td><td>{feature(pages, key, "China")}</td><td>{feature(pages, key, "US")}</td></tr>)}</tbody></table></div> : <p>Local-feature results are unavailable.</p>}
      <p className="learning-note">These are keyword matches, not proof that a service works or a registration is valid. They do not establish what the models know or what users prefer.</p></div></article>
    <article className="learning-section"><div className="learning-number">03</div><div><span>TEXT AND DENSITY</span><h2>Our four-model study produced different amounts of text</h2><p>The selected China-developed models averaged <strong>{textBlocks(study, "China")} text blocks</strong> per home page; the selected US-developed models averaged <strong>{textBlocks(study, "US")}</strong>. This resembles the item-rich layouts discussed in <a href="https://ris.utwente.nl/ws/files/287498030/10.1109_procomm53155.2022.00023.pdf" target="_blank" rel="noreferrer">Li and colleagues’ review ↗</a>, but our HTML text-block count is a different measure.</p><small>80 Spark sites · four selected models · 40 home pages in each group. The two China-developed models are from the same lab.</small></div></article>
    <article className="learning-section"><div className="learning-number">04</div><div><span>HOMOGENIZATION</span><h2>A question about shared visual patterns</h2><p><a href="https://arxiv.org/abs/2609.38183" target="_blank" rel="noreferrer">Boussioux and colleagues ↗</a> found visual concentration among 73 websites created using one tool. That motivates looking for shared patterns in our data, but our model-identity test does not show that our sites collapse into a few designs.</p><p>Our current similarity proxies compare a snapshot of screenshots. They cannot establish whether designs are becoming more homogeneous over time.</p></div></article>
    <article className="learning-section"><div className="learning-number">05</div><div><span>TO TEST</span><h2>Does the starting setup change how much models differ?</h2><p>Our sites and Arena sites were produced in different environments, but their models, prompts and tasks also differ. We cannot isolate the effect of using HTML, CSS and JavaScript versus the Arena React-based setup from these data.</p><p>A controlled follow-up could run the same models and prompts with both starting setups, repeat generations and compare the resulting designs.</p></div></article>
    <p className="learning-source">Sources: <a href="/arena/compare">our generated-site measures</a>, <a href="/arena/compare?data=arena">Arena measures</a>, and <a href="/arena/compare?data=comparison">the dataset and similarity comparison</a>. The feature counts include 80 sites from China-developed models and 118 from US-developed models, not the separate Arena sites.</p>
  </div>;
}
