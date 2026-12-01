import Link from "next/link";
import { notFound } from "next/navigation";
import { loadOwnSites } from "@/lib/own-sites";
import { OwnSitesList } from "@/components/own-sites-list";
import { ArenaDatasetNav } from "@/components/arena-dataset-nav";
import "../research.css";

export const instant = false;
export default async function OwnSitesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const sites = await loadOwnSites().catch(() => []);
  const ready = sites.filter((site) => site.ready).length;
  return <main className="arena-dashboard">
    <ArenaDatasetNav active="ours" />
    <section aria-label="Dataset selection"><div className="arena-section-heading"><div><p className="arena-eyebrow">DATASET SELECTION</p><p className="arena-dataset-source">Websites generated for our research study.</p></div></div><div className="arena-stats">
      {[{ label: "Generated sites", value: sites.length, description: "Sites generated across the study and new-labs rounds." }, { label: "Home pages available", value: ready, description: "Sites with a home-page file ready to preview. Individual interactions may not work." }, { label: "Models", value: new Set(sites.map((site) => site.model)).size, description: "Models represented across the generated-site collections." }].map((card) => <div className="arena-card arena-dataset-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong><p>{card.description}</p></div>)}
    </div></section>
    <section aria-label="Generated websites"><div className="arena-section-heading"><p className="arena-eyebrow">GENERATED WEBSITES</p></div><div className="arena-compare-entry"><div><strong>Explore model properties</strong><span>Compare the measurements from our generated sites.</span></div><Link href="/arena/compare">View graphs →</Link></div><p className="own-note">External resources are blocked; cached public images and labeled placeholders may be used in previews. The 11 ERNIE sites have not been measured.</p><OwnSitesList sites={sites} /></section>
  </main>;
}
