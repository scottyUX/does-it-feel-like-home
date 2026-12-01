import { StudyContact } from "@/components/study-contact";
import { StudyShell } from "@/components/study-shell";
import { redirect } from "next/navigation";
import { galleryIsOpen, restartStudy } from "@/lib/actions";
import { copy } from "@/lib/copy";
import { readVisit } from "@/lib/session";

export const instant = false;

export default async function DonePage() {
  const visit = await readVisit();
  if (!visit) redirect("/");
  if (visit.phase === "pair") redirect("/compare");
  if (visit.phase === "background") redirect("/background");
  const text = copy[visit.locale];
  const canRestart = await galleryIsOpen();
  return (
    <StudyShell locale={visit.locale} lockHistory>
      <div className="static-page">
        <main className="thank-you-card">
          <div className="completion-mark" aria-hidden="true">
            <span />
          </div>
          <h1>{text.thanksTitle}</h1>
          <p>{text.thanksBody}</p>
          <strong>{text.thanksClose}</strong>
          <StudyContact locale={visit.locale} />
          {canRestart ? (
            <form action={restartStudy} className="restart-study">
              <button type="submit">Start again (testing)</button>
            </form>
          ) : null}
        </main>
      </div>
    </StudyShell>
  );
};
