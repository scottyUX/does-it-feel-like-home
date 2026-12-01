import { redirect } from "next/navigation";
import { LanguageChoice } from "@/components/language-choice";
import { readVisit } from "@/lib/session";
export const instant = false;
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ language?: string | string[] }>;
}) {
  const [visit, { language }] = await Promise.all([readVisit(), searchParams]);
  if (visit?.phase === "pair") {
    if (language === "change" && visit.pair.pairIndex === 0 && !visit.pair.tourDone)
      return <LanguageChoice changingLanguage />;
    redirect(visit.pair.tourDone ? "/compare" : "/intro");
  }
  if (visit?.phase === "background") redirect("/background");
  if (visit?.phase === "done") redirect("/done");
  return <LanguageChoice />;
}
