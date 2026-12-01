import { readFile } from "node:fs/promises";
import path from "node:path";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArenaDatasetNav } from "@/components/arena-dataset-nav";
import { ArenaPairList } from "@/components/arena-pair-list";
import "./research.css";
import type { ScoreFile } from "@/components/arena-pair-list";

export const instant = false;

type Report = {
  dataset_sha256: string;
  total_rows: number;
  eligible_pairs: number;
  selected_pairs: number;
  seed: number;
  exclusions: Record<string, number>;
  unmapped_models: Record<string, number>;
};

type Pair = {
  id: string;
  model_a: string;
  model_b: string;
  origin_a: string;
  origin_b: string;
  winner: string;
  category: string;
};

async function loadPilot(): Promise<{ report: Report; pairs: Pair[]; scores: ScoreFile | null } | null> {
  const folder = path.join(process.cwd(), "arena-data", "pilot");
  try {
    const [report, pairs] = await Promise.all([
      readFile(path.join(folder, "selection.json"), "utf8"),
      readFile(path.join(folder, "pairs.json"), "utf8"),
    ]);
    const scores = await readFile(path.join(folder, "score-matches.json"), "utf8").then((content) => JSON.parse(content) as ScoreFile).catch(() => null);
    return { report: JSON.parse(report), pairs: JSON.parse(pairs), scores };
  } catch {
    return null;
  }
}

export default async function ArenaPage() {
  // The Arena pilot data is private and only exists locally; elsewhere show our own sites.
  if (process.env.NODE_ENV !== "development") redirect("/arena/ours");
  const pilot = await loadPilot();

  return (
    <main className="arena-dashboard">
      <ArenaDatasetNav active="arena" />
      <section aria-label="Dataset selection">
        <div className="arena-section-heading"><div><p className="arena-eyebrow">DATASET SELECTION</p><p className="arena-dataset-source">Source: <a href="https://huggingface.co/datasets/lmarena-ai/arena-webdev-preferences" target="_blank" rel="noreferrer">Arena WebDev Preferences on Hugging Face ↗</a></p></div></div>
        <div className="arena-stats">
          {[ { label: "Dataset rows", value: pilot?.report.total_rows, description: "Each row is one Arena battle: a shared prompt, two model outputs and a vote." },
             { label: "Eligible pairs", value: pilot?.report.eligible_pairs, description: "Chinese-language prompts with a valid vote and one US-developed and one China-developed model in our provisional mapping." },
             { label: "Selected pairs", value: pilot?.report.selected_pairs, description: "A random pilot sample chosen from eligible pairs to test the review and rendering workflow. The original selection was not score-matched." } ].map(({ label, value, description }) => (
            <div className="arena-card arena-dataset-card" key={label}><span>{label}</span><strong>{value === undefined ? "—" : Number(value).toLocaleString()}</strong><p>{description}</p></div>
          ))}
        </div>
        {!pilot && <div className="arena-empty"><h3>No pilot results yet</h3><p>Create and review a model-origin mapping, then run the selection command in <code>arena/README.md</code>. Results placed in <code>arena-data/pilot</code> will appear here.</p></div>}
      </section>
      {pilot && <>
        <section aria-label="Model comparisons"><div className="arena-section-heading"><p className="arena-eyebrow">MODEL COMPARISONS</p></div>
          <div className="arena-compare-entry"><div><strong>Explore model properties</strong><span>See measured pilot sites side by side.</span></div><Link href="/arena/compare">View graphs →</Link></div>
          <ArenaPairList pairs={pilot.pairs} scores={pilot.scores} />
        </section>
      </>}
      <footer>Exploratory research tool · Model developer location does not identify users or cultural preferences.</footer>
    </main>
  );
}
