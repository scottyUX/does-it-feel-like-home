import { Clock, Laptop, Lock, MessageCircle } from "lucide-react";
import Link from "next/link";
import { StudyContact } from "@/components/study-contact";
import { StudyShell } from "@/components/study-shell";
import { copy } from "@/lib/copy";
import type { Locale } from "@/lib/types";

type IntroductionProps = {
  locale: Locale;
  pairCount: number;
  canChangeLanguage: boolean;
};

export const Introduction = ({ locale, pairCount, canChangeLanguage }: IntroductionProps) => {
  const text = copy[locale];
  const pairLabel = text.welcomePairCount
    .replace("{count}", String(pairCount))
    .replace("{pairs}", pairCount === 1 ? "pair" : "pairs");

  // The university's name never breaks across two lines.
  const [leadBefore, leadAfter] = text.welcomeLead.split(text.welcomeKeepTogether);

  return (
    <StudyShell locale={locale} lockHistory>
      <div className="static-page intro-page">
        <main className="intro-card">
          <header className="intro-heading">
            <h1>{text.welcomeTitle}</h1>
            <p>
              {leadBefore}
              <span className="keep-together">{text.welcomeKeepTogether}</span>
              {leadAfter}
              <strong>{pairLabel}</strong>
              {text.welcomeTask}
            </p>
          </header>
          <ol className="how-it-works">
            {text.howSteps.map(([before, emphasis, after], index) => (
              <li key={emphasis}>
                <span aria-hidden="true">{index + 1}</span>
                <p>
                  {before}
                  <strong>{emphasis}</strong>
                  {after}
                </p>
              </li>
            ))}
          </ol>
          <ul className="study-details">
            <li>
              <Clock aria-hidden="true" />
              {text.detailTime}
            </li>
            <li>
              <Laptop aria-hidden="true" />
              {text.detailDevice}
            </li>
            <li>
              <Lock aria-hidden="true" />
              {text.detailAnonymous}
            </li>
            <li>
              <MessageCircle aria-hidden="true" />
              {text.opinionNote}
            </li>
          </ul>
          <div className="intro-action">
            <StudyContact locale={locale} />
            <div className="intro-navigation">
              {canChangeLanguage ? (
                <Link href="/?language=change" className="study-back">
                  <span aria-hidden="true">←</span> {text.back}
                </Link>
              ) : null}
              <Link href="/compare?tour=1" className="next-button">
                {text.continueToTour} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </main>
      </div>
    </StudyShell>
  );
};
