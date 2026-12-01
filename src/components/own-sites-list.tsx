"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArenaModelMark } from "@/components/arena-model-mark";
import type { OwnSite } from "@/lib/own-sites";

const pageSize = 24;
type SitePair = { first: OwnSite; second: OwnSite };
function buildPairs(sites: OwnSite[]): SitePair[] {
  const groups = new Map<string, OwnSite[]>();
  for (const site of sites) {
    const key = `${site.type}\0${site.language}`;
    groups.set(key, [...(groups.get(key) ?? []), site]);
  }
  return [...groups.values()].flatMap((group) => group.flatMap((first, index) => group.slice(index + 1).filter((second) => first.model !== second.model && ((first.origin === "China" && second.origin === "US") || (first.origin === "US" && second.origin === "China"))).map((second) => ({ first, second }))));
}
function Side({ site }: { site: OwnSite }) {
  return <div className="match-side"><div className="match-model"><div className="model-mark"><ArenaModelMark model={site.model} /></div><div className="model-description"><strong>{site.model}</strong><span>{site.collection === "study" ? "Study" : site.collection === "new-labs-round1" ? "New labs · round 1" : "ERNIE · round 2"}</span>{!site.ready && <span>Homepage unavailable</span>}</div></div></div>;
}
export function OwnSitesList({ sites }: { sites: OwnSite[] }) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [type, setType] = useState("");
  const [language, setLanguage] = useState("");
  const [page, setPage] = useState(0);
  const pairs = useMemo(() => buildPairs(sites), [sites]);
  const visible = pairs.filter(({ first: a, second: b }) => (!first || !second || first !== second) && (!type || a.type === type) && (!language || a.language === language) && (!first || a.model === first || b.model === first) && (!second || a.model === second || b.model === second));
  const models = [...new Set(sites.map((site) => site.model))].sort();
  const types = [...new Set(sites.map((site) => site.type))].sort();
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pages - 1);
  const view = visible.slice(current * pageSize, (current + 1) * pageSize);
  function change(set: (value: string) => void, value: string) { set(value); setPage(0); }
  return <><p className="own-note">Pairs include one China-developed and one US-developed model, matched by site type and prompt language. A site can appear in multiple pairs; briefs and generation setups may differ.</p><div className="arena-filters"><label>First model<select value={first} onChange={(event) => change(setFirst, event.target.value)}><option value="">All models</option>{models.map((item) => <option key={item}>{item}</option>)}</select></label><label>Second model<select value={second} onChange={(event) => change(setSecond, event.target.value)}><option value="">All models</option>{models.map((item) => <option key={item}>{item}</option>)}</select></label><label>Site type<select value={type} onChange={(event) => change(setType, event.target.value)}><option value="">All site types</option>{types.map((item) => <option key={item}>{item}</option>)}</select></label><label>Prompt language<select value={language} onChange={(event) => change(setLanguage, event.target.value)}><option value="">Both languages</option><option value="en">English</option><option value="zh">Chinese</option></select></label><button type="button" onClick={() => { setFirst(""); setSecond(""); setType(""); setLanguage(""); setPage(0); }} disabled={!first && !second && !type && !language}>Clear filters</button><span className="arena-filter-count" aria-live="polite">{visible.length.toLocaleString()} comparisons</span></div>
    {view.length ? <><div className="match-list">{view.map(({ first: a, second: b }, index) => <article className="match-card" key={`${a.collection}/${a.id}:${b.collection}/${b.id}`}><div className="match-heading"><span>PAIR {String(current * pageSize + index + 1).padStart(2, "0")}</span><span>{a.type.replaceAll("-", " ")}</span><span className="match-id">{a.language === "zh" ? "Chinese" : "English"} prompt</span></div><div className="match-body"><Side site={a} /><div className="match-versus" aria-label="compared with">vs</div><Side site={b} /></div><Link className="match-card-link" href={`/arena/ours/${encodeURIComponent(a.collection)}/${encodeURIComponent(a.id)}?other=${encodeURIComponent(`${b.collection}/${b.id}`)}`} aria-label={`Compare ${a.type} sites by ${a.model} and ${b.model}`} /></article>)}</div><nav className="own-pair-pagination" aria-label="Comparison pages"><button type="button" onClick={() => setPage(current - 1)} disabled={current === 0}>Previous</button><span>Page {current + 1} of {pages}</span><button type="button" onClick={() => setPage(current + 1)} disabled={current + 1 === pages}>Next</button></nav></> : <div className="arena-empty"><h3>No matching comparisons</h3><p>Try changing the model, site type or language filters.</p></div>}
  </>;
}
