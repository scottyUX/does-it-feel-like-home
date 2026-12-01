import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export type OwnSite = { collection: "study" | "new-labs-round1" | "new-labs-round2"; id: string; model: string; origin: string; language: string; type: string; ready: boolean };
type IndexRow = { collection: OwnSite["collection"]; path: string; model: string; origin: string; prompt_language: string; site_type: string };

export async function loadOwnSites(): Promise<OwnSite[]> {
  const records = JSON.parse(await readFile(path.join(process.cwd(), "data/own-sites-index.json"), "utf8")) as IndexRow[];
  return Promise.all(records.map(async (record) => {
    const id = record.path.split("/").pop() ?? "";
    const ready = await stat(path.join(process.cwd(), "all-sites", record.collection, id, "index.html")).then((info) => info.isFile()).catch(() => false);
    return { collection: record.collection, id, model: record.model, origin: record.origin, language: record.prompt_language, type: record.site_type, ready };
  }));
}

export async function loadOwnMeasurements(site: OwnSite): Promise<Record<string, number> | null> {
  if (site.collection === "new-labs-round2") return null;
  // Each path is written out in full so the build bundles only these two files.
  const pages = await (site.collection === "study" ? readFile(path.join(process.cwd(), "research/results/study/pages.json"), "utf8") : readFile(path.join(process.cwd(), "research/results/new-labs/pages.json"), "utf8")).then((s) => JSON.parse(s) as Record<string, unknown>[]).catch(() => [] as Record<string, unknown>[]);
  const page = pages.find((row) => row.site === site.id && row.is_home === 1);
  if (!page) return null;
  return Object.fromEntries(Object.entries(page).filter(([key, value]) => !["is_home", "javascript_errors", "blocked_requests"].includes(key) && typeof value === "number" && Number.isFinite(value))) as Record<string, number>;
}
