"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { OwnSite } from "@/lib/own-sites";
import { measureGroups } from "@/lib/arena/study-measures";

const name = (site: OwnSite) => `${site.model} · ${site.collection === "study" ? "Study" : site.collection === "new-labs-round1" ? "New labs" : "ERNIE"}`;
const url = (site: OwnSite) => `/api/own-sites/${encodeURIComponent(site.collection)}/${encodeURIComponent(site.id)}/index.html`;
type Props = { site: OwnSite; alternatives: { site: OwnSite; measurements: Record<string, number> | null }[]; measurements: Record<string, number> | null; prompt: string; previous?: string; next?: string; initialOther?: string };

export function OwnSiteViewer({ site, alternatives, measurements, prompt, previous, next, initialOther }: Props) {
  const [second, setSecond] = useState(initialOther ?? (alternatives[0] ? `${alternatives[0].site.collection}/${alternatives[0].site.id}` : ""));
  const [active, setActive] = useState<"first" | "second">("first");
  const properties = useRef<HTMLDialogElement>(null);
  const promptDialog = useRef<HTMLDialogElement>(null);
  const other = alternatives.find((item) => `${item.site.collection}/${item.site.id}` === second);
  const measures = measureGroups.flatMap((group) => group.measures).filter((item) => measurements?.[item.key] != null || other?.measurements?.[item.key] != null);
  return <main className="own-review"><header className="own-review-header"><div className="own-review-actions"><Link href="/arena/ours">← All sites</Link><button type="button" onClick={() => promptDialog.current?.showModal()}>Prompt</button><button type="button" onClick={() => properties.current?.showModal()}>View properties</button></div><nav aria-label="Site navigation">{previous ? <Link href={previous}>Previous</Link> : <span>Previous</span>}{next ? <Link href={next}>Next</Link> : <span>Next</span>}</nav></header>
    <div className="own-review-intro"><div><span>{site.type.replaceAll("-", " ")} · {site.language === "zh" ? "Chinese" : "English"} prompt</span><h1>Compare generated sites</h1></div><label>Compare with<select value={second} onChange={(event) => { setSecond(event.target.value); setActive("first"); }}><option value="">No comparison</option>{alternatives.map(({ site: candidate }) => <option key={`${candidate.collection}/${candidate.id}`} value={`${candidate.collection}/${candidate.id}`}>{name(candidate)}</option>)}</select></label></div>
    <p className="own-note">Sites share a topic and prompt language; the full instructions or generation setup may differ. External resources and form submissions are blocked. Cached public images may be shown; missing images use labeled placeholders. Measurements remain from the original render.</p>
    <div className="own-preview-tabs" role="tablist" aria-label="Choose a website">{([site, other?.site] as const).map((item, index) => item && <button key={`${item.collection}/${item.id}`} type="button" role="tab" aria-selected={active === (index ? "second" : "first")} onClick={() => setActive(index ? "second" : "first")}>{item.model}</button>)}</div>
    <div className="own-preview-grid">{([site, other?.site] as const).map((item, index) => item && <section key={`${item.collection}/${item.id}`} className={active === (index ? "second" : "first") ? "own-preview-panel is-active" : "own-preview-panel"}><div><strong>{item.model}</strong><span>{item.origin}</span></div>{item.ready ? <iframe title={`${item.model} website`} src={url(item)} sandbox="allow-scripts" referrerPolicy="no-referrer" /> : <p>Homepage is unavailable.</p>}</section>)}</div>
    <dialog ref={promptDialog} className="arena-prompt-dialog" aria-labelledby="own-prompt-title"><div className="arena-dialog-header"><div><span>PROMPT</span><h2 id="own-prompt-title">Site brief</h2></div><button type="button" aria-label="Close prompt" onClick={() => promptDialog.current?.close()}>×</button></div><section><p>{prompt}</p></section><p className="arena-dialog-note">This brief may not include every instruction or repair used during generation.</p></dialog>
    <dialog ref={properties} className="arena-properties-dialog" aria-labelledby="own-properties-title"><div className="arena-dialog-header"><div><span>MEASUREMENTS</span><h2 id="own-properties-title">Compare properties</h2></div><button type="button" aria-label="Close properties" onClick={() => properties.current?.close()}>×</button></div><p className="arena-properties-intro">Existing home-page measurements. Unavailable values were not measured; values are descriptive and not verified by human review.</p><div className="arena-properties-table"><div className="arena-property-row arena-property-head"><div>Property</div><div>{site.model}</div><div>{other?.site.model ?? "No comparison"}</div></div>{measures.map((measure) => <div className="arena-property-row" key={measure.key}><div title={measure.calculation}>{measure.label}</div>{[measurements, other?.measurements].map((values, index) => <div key={index}>{values?.[measure.key] == null ? "Not measured" : Number(values[measure.key].toFixed(3)).toLocaleString()}</div>)}</div>)}</div>{!measures.length && <p>No measurements are available for these sites.</p>}</dialog>
  </main>;
}
