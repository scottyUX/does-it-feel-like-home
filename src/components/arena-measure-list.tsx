"use client";

import { useRef, useState } from "react";
import { ArenaResearchIndicator } from "@/components/arena-research-indicator";
import { SignalPlot, type SignalPage } from "@/components/country-signal-plots";
import { measureGroups, measureNotes, type StudyMeasure } from "@/lib/arena/study-measures";

const highlights = new Set(["visible_elements_first_screen", "footer_links", "visible_links", "page_screens", "price_in_yuan"]);
const binary = new Set(["has_hover_menu", "price_in_yuan", "china_phone", "icp_record", "wechat", "alipay", "chinese_platforms", "western_platforms", "qr_code", "chinese_date", "login", "customer_service", "search_box", "language_switch"]);

function groupAverage(pages: SignalPage[], key: string, origin: SignalPage["origin"]) {
  const models = new Map<string, number[]>();
  for (const page of pages) {
    const value = page.values[key];
    if (page.origin !== origin || typeof value !== "number" || !Number.isFinite(value)) continue;
    const values = models.get(page.model) ?? [];
    values.push(value);
    models.set(page.model, values);
  }
  const means = [...models.values()].map((values) => values.reduce((a, b) => a + b, 0) / values.length);
  return means.length ? { value: means.reduce((a, b) => a + b, 0) / means.length, models: means.length, sites: [...models.values()].reduce((n, values) => n + values.length, 0) } : null;
}

function AverageCell({ pages, measure, origin }: { pages: SignalPage[]; measure: StudyMeasure; origin: SignalPage["origin"] }) {
  const result = groupAverage(pages, measure.key, origin);
  if (!result) return <td>—<small>No data</small></td>;
  const formatted = binary.has(measure.key) ? `${(result.value * 100).toFixed(1)}%` : result.value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return <td className="measure-average"><strong>{formatted}</strong><small>{result.models} {result.models === 1 ? "model" : "models"} · {result.sites} sites</small></td>;
}

export function ArenaMeasureList({ pages, rowBy }: { pages: SignalPage[]; rowBy: "model" | "lab" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<StudyMeasure | null>(null);
  const [prompt, setPrompt] = useState("all");
  const [listPrompt, setListPrompt] = useState("all");
  const shown = prompt === "all" ? pages : pages.filter((page) => page.prompt === prompt);
  const listPages = listPrompt === "all" ? pages : pages.filter((page) => page.prompt === listPrompt);
  const available = selected ? shown.filter((page) => page.values[selected.key] != null).length : 0;
  function open(measure: StudyMeasure) {
    setSelected(measure);
    setPrompt(listPrompt);
    dialog.current?.showModal();
  }
  return <section className="measure-list">
    <h2>All 40 measures and how they are calculated</h2><p className="research-expectation-note">Indicators describe tentative findings from research on websites, not proven predictions about model origin. Select an indicator for its source and limits.</p>
    <div className="measure-average-controls"><p>Each value is the average of individual model averages, giving each model equal weight. Percentages show the average share per model of sites with the feature. Missing measurements are excluded.{rowBy === "lab" && " Arena distribution graphs average labs, so their group values may differ from these model-weighted averages."}</p><label>Prompt language <select value={listPrompt} onChange={(event) => setListPrompt(event.target.value)}><option value="all">Both languages</option><option value="zh">Chinese prompts</option><option value="en">English prompts</option></select></label></div>
    <ul>{measureNotes.map((note) => <li key={note}>{note}</li>)}</ul>
    {measureGroups.map((group) => <div className="arena-table-wrap" key={group.name}><table>
      <caption>{group.name}</caption><thead><tr><th>Measure</th><th>Chinese-developed models</th><th>US-developed models</th><th>How it is calculated</th><th>Distribution</th></tr></thead>
      <tbody>{group.measures.map((measure) => <tr key={measure.key}><td><strong>{measure.label}</strong>{highlights.has(measure.key) && <span className="measure-tag">One of the five</span>}<small><code>{measure.key}</code></small><ArenaResearchIndicator measure={measure.key} /></td><AverageCell pages={listPages} measure={measure} origin="China" /><AverageCell pages={listPages} measure={measure} origin="US" /><td>{measure.calculation}</td><td><button className="distribution-open" type="button" onClick={() => open(measure)} aria-label={`Show distribution for ${measure.label}`}>View distribution</button></td></tr>)}</tbody>
    </table></div>)}
    <dialog ref={dialog} className="distribution-dialog" aria-labelledby="distribution-dialog-title">
      <div className="arena-dialog-header"><div><span>MEASURE DISTRIBUTION</span><h2 id="distribution-dialog-title">{selected?.label}</h2></div><button type="button" aria-label="Close distribution" onClick={() => dialog.current?.close()}>×</button></div>
      <div className="distribution-controls"><p>Dots represent measured sites. Group means give equal weight to each {rowBy}; the overall value gives equal weight to each site.</p><label>Prompt language <select value={prompt} onChange={(event) => setPrompt(event.target.value)}><option value="all">Both languages</option><option value="zh">Chinese prompts</option><option value="en">English prompts</option></select></label></div>
      {selected && (available ? <><p className="distribution-coverage">{available} of {shown.length} sites have a value for this measure.</p><SignalPlot key={selected.key} signal={{ key: selected.key, label: selected.label, unit: binary.has(selected.key) ? "of sites" : "per site", share: binary.has(selected.key) }} pages={shown} rowBy={rowBy} /></> : <p>No measurements are available for this selection.</p>)}
    </dialog>
  </section>;
}
