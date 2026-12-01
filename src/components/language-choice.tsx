"use client";
import { StudyShell } from "@/components/study-shell";

import { useState, useTransition } from "react";
import { changeStudyLanguage, createSession } from "@/lib/actions";
import { copy } from "@/lib/copy";
import type { Locale } from "@/lib/types";

export const LanguageChoice = ({ changingLanguage = false }: { changingLanguage?: boolean }) => {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const handleChoose = (locale: Locale) => {
    setError("");
    startTransition(async () => {
      const result = changingLanguage
        ? await changeStudyLanguage(locale)
        : await createSession(locale, {
            screen: { width: innerWidth, height: innerHeight },
            browser: navigator.userAgent,
          });
      if (result?.error) setError(result.error);
    });
  };

  return (
    <StudyShell>
      <div className="static-page language-page">
        <main className="language-card">
          <p className="concept-kicker">
            <span lang="zh-CN">{copy.zh.studyKicker}</span> · {copy.en.studyKicker}
          </p>
          <h1 lang="zh-CN">{copy.zh.chooseLanguage}</h1>
          <p className="language-subtitle">{copy.en.chooseLanguage}</p>
          <div className="language-actions">
            <button
              type="button"
              className="next-button"
              disabled={pending}
              lang="zh-CN"
              onClick={() => handleChoose("zh")}
            >
              {copy.zh.chinese}
              <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="next-button next-button--secondary"
              disabled={pending}
              onClick={() => handleChoose("en")}
            >
              {copy.en.english}
              <span aria-hidden="true">→</span>
            </button>
          </div>
          {error ? (
            <p className="study-error" role="alert">
              {error}
            </p>
          ) : null}
        </main>
      </div>
    </StudyShell>
  );
};
