"use client";

import { useState } from "react";

type Summary = { count: number; mean: number; median: number; q25: number; q75: number };
type SimilarityRow = { dataset: "ours" | "arena"; language: "zh" | "en"; candidate_pairs: number; sites: number; layout: Summary | null; color: Summary | null };
export type SimilarityData = { method_version: string; results: SimilarityRow[]; missing_screenshot_count: number; blank_screenshot_count: number };
const percentage = (value: number) => `${Math.round(value * 100)}%`;

export function ArenaSimilarity({ data }: { data: SimilarityData }) {
  const [language, setLanguage] = useState<"zh" | "en">("zh");
  const shown = data.results.filter((row) => row.language === language);
  return <section className="dataset-homogeneity" aria-labelledby="similarity-heading">
    <span>EXPLORATORY SNAPSHOT</span><h2 id="similarity-heading">How similar do the sites look?</h2>
    <p>These scores describe similarity in the available screenshots. They cannot show whether designs are becoming more similar over time.</p>
    <label className="similarity-filter">Prompt language <select value={language} onChange={(event) => setLanguage(event.target.value as "zh" | "en")}><option value="zh">Chinese prompts</option><option value="en">English prompts</option></select></label>
    <div className="similarity-grid">{([['layout', 'Spatial-detail similarity'], ['color', 'Color-distribution similarity']] as const).map(([key, label]) => <article className="similarity-card" key={key}>
      <h3>{label}</h3><p>{key === 'layout' ? 'Compares where screenshot edges occur. Text, images and color contrast also affect this proxy; it is not a pure layout measure.' : 'Compares how many pixels fall in 64 broad RGB color bins. It does not account for where colors appear.'}</p>
      {shown.map((row) => {
        const value = row[key];
        return <div className="similarity-row" key={row.dataset}><div><strong>{row.dataset === 'ours' ? 'Our generated sites' : 'Arena battles'}</strong><span>{value ? `${value.count.toLocaleString()} comparisons · ${row.sites} sites` : 'Not available'}</span></div>{value && <><div className="similarity-track" role="img" aria-label={`${label}: median ${percentage(value.median)}, middle half ${percentage(value.q25)} to ${percentage(value.q75)}`}><i className="similarity-range" style={{ left: percentage(value.q25), width: percentage(value.q75 - value.q25) }} /><i className="similarity-median" style={{ left: percentage(value.median) }} /></div><strong>{percentage(value.median)}</strong></>}</div>;
      })}
      <div className="similarity-axis"><span>0% less similar</span><span>100% identical by this measure</span></div>
    </article>)}</div>
    <p className="similarity-legend">Marker: median pair similarity. Bar: middle 50% of pairs. Pairs reuse sites, so they are not independent observations.</p>
    <p>Our sites: up to 198 home pages from the 80 Spark and 118 new-labs round 1 sites, compared across different models within site type and prompt language; briefs and generation environments can differ. The six frontier and 11 ERNIE sites are not included. Arena: the two sides of each complete measured battle. These sampling rules differ, so the dataset summaries are not a controlled comparison. Screenshots show the first screen at a fixed viewport with external resources blocked. The measures are experimental and have not been validated against human judgments. Uniform screenshots with no detectable edges are excluded from both comparisons.</p>
    <p>These are our simple proxies, not the layout-tree and perceptual color distances used by <a href="https://aux.engineering.ucsc.edu/publications/Goree_Doosti_Crandall_Su-HomogenizationWebDesign-CHI21.pdf" target="_blank" rel="noreferrer">Goree et al. (2021)</a>. {data.blank_screenshot_count > 0 && `${data.blank_screenshot_count} uniform screenshot(s) were excluded. `}{data.missing_screenshot_count > 0 && `${data.missing_screenshot_count} indexed screenshot(s) were unavailable.`}</p>
  </section>;
}
