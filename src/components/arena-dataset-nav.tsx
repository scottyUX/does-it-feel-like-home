import Link from "next/link";

export function ArenaDatasetNav({ active }: { active: "arena" | "ours" }) {
  return <nav className="data-tabs arena-dataset-tabs" aria-label="Select dataset">{process.env.NODE_ENV === "development" && <Link href="/arena" aria-current={active === "arena" ? "page" : undefined}>Arena</Link>}<Link href="/arena/ours" aria-current={active === "ours" ? "page" : undefined}>Our own</Link></nav>;
}
