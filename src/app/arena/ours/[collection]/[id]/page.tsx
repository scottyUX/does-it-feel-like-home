import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { loadOwnSites, loadOwnMeasurements } from "@/lib/own-sites";
import { OwnSiteViewer } from "@/components/own-site-viewer";
import "../../../research.css";

export const instant = false;
export default async function OwnSitePage({ params, searchParams }: { params: Promise<{ collection: string; id: string }>; searchParams: Promise<{ other?: string | string[] }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { collection, id } = await params;
  const selectedOther = (await searchParams).other;
  const sites = await loadOwnSites();
  const index = sites.findIndex((item) => item.collection === collection && item.id === id);
  if (index < 0) notFound();
  const site = sites[index];
  const candidates = sites.filter((item) => item.type === site.type && item.language === site.language && (item.id !== site.id || item.collection !== site.collection) && ((site.origin === "China" && item.origin === "US") || (site.origin === "US" && item.origin === "China")));
  candidates.sort((a, b) => Number(b.origin !== site.origin) - Number(a.origin !== site.origin) || a.model.localeCompare(b.model));
  const [measurements, alternatives, prompt] = await Promise.all([
    loadOwnMeasurements(site),
    Promise.all(candidates.map(async (candidate) => ({ site: candidate, measurements: await loadOwnMeasurements(candidate) }))),
    readFile(path.join(process.cwd(), "prompts", ...(site.language === "zh" ? ["zh"] : []), `${site.type}.txt`), "utf8").catch(() => "The brief is not available in the local prompt folder."),
  ]);
  const link = (offset: number) => sites[index + offset] ? `/arena/ours/${encodeURIComponent(sites[index + offset].collection)}/${encodeURIComponent(sites[index + offset].id)}` : undefined;
  const initialOther = typeof selectedOther === "string" && candidates.some((candidate) => `${candidate.collection}/${candidate.id}` === selectedOther) ? selectedOther : undefined;
  return <OwnSiteViewer key={`${collection}/${id}/${initialOther ?? ""}`} initialOther={initialOther} site={site} alternatives={alternatives} measurements={measurements} prompt={prompt} previous={link(-1)} next={link(1)} />;
}
