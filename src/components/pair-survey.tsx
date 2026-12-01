"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { Info, Maximize, Minimize, Pencil } from "lucide-react";
import { StudyShell } from "@/components/study-shell";
import { WebsiteAnnotations } from "@/components/website-annotations";
import { usePairDraft } from "@/hooks/use-pair-draft";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { restartStudy, submitPair } from "@/lib/actions";
import { copy, reasonPrompts } from "@/lib/copy";
import type {
  CurrentPair,
  Enjoyment,
  OriginChoice,
  ReasonTag,
  ReasonTags,
  ReasonOther,
  WebsiteSide,
  WebsiteMark,
  PairDraft,
  SiteDetails,
} from "@/lib/types";

type PairSurveyProps = {
  pair: CurrentPair;
  showTour: boolean;
  details?: SiteDetails;
};

type SiteTab = "a" | "b";

type Rect = { top: number; left: number; width: number; height: number };

// SVG path for a rounded rectangle, so the scrim hole matches the ring's corners. Radii go top-left, top-right, bottom-right, bottom-left.
const roundedRectPath = (
  { top, left, width, height }: Rect,
  [tl, tr, br, bl]: [number, number, number, number],
) => {
  const right = left + width;
  const bottom = top + height;
  return [
    `M${left + tl} ${top}`,
    `H${right - tr}`,
    `A${tr} ${tr} 0 0 1 ${right} ${top + tr}`,
    `V${bottom - br}`,
    `A${br} ${br} 0 0 1 ${right - br} ${bottom}`,
    `H${left + bl}`,
    `A${bl} ${bl} 0 0 1 ${left} ${bottom - bl}`,
    `V${top + tl}`,
    `A${tl} ${tl} 0 0 1 ${left + tl} ${top}`,
    "Z",
  ].join(" ");
};

export const PairSurvey = ({ pair, showTour, details }: PairSurveyProps) => {
  const text = copy[pair.locale];
  const router = useRouter();
  const surveyRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<SiteTab>("a");
  const [tourStep, setTourStep] = useState<number | null>(showTour ? 0 : null);
  const [loaded, setLoaded] = useState({ a: false, b: false });
  const { state, setState, ready, saveError, clearDraft } = usePairDraft(
    pair,
    tab,
    tourStep !== null,
    loaded[tab],
  );
  const {
    step,
    enjoyment,
    leftScore,
    rightScore,
    origin,
    tags,
    other,
    note,
    metrics,
    marks,
  } = state;
  const setStep = (step: number) => {
    setHintKey(null);
    setState((previous) => ({ ...previous, step }));
  };
  const recordAnswer = (values: Partial<PairDraft>, index: number) => {
    setState((previous) => {
      const answerTimes = [...previous.metrics.answerTimes];
      answerTimes[index] =
        previous.metrics.viewingMs.a + previous.metrics.viewingMs.b;
      return {
        ...previous,
        ...values,
        metrics: { ...previous.metrics, answerTimes },
      };
    });
  };
  const setEnjoyment = (enjoyment: Enjoyment) => recordAnswer({ enjoyment }, 0);
  const setLeftScore = (leftScore: number) => recordAnswer({ leftScore }, 1);
  const setRightScore = (rightScore: number) => recordAnswer({ rightScore }, 1);
  const setOrigin = (origin: OriginChoice) => recordAnswer({ origin }, 2);
  const setNote = (note: string) =>
    setState((previous) => ({ ...previous, note }));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [hintKey, setHintKey] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const frames = useRef<Record<WebsiteSide, HTMLIFrameElement | null>>({
    a: null,
    b: null,
  });
  const [failed, setFailed] = useState({ a: false, b: false });
  const [measuredSpot, setMeasuredSpot] = useState<
    (Rect & { step: number }) | null
  >(null);
  const spot = measuredSpot?.step === tourStep ? measuredSpot : null;

  const bothSeen = state.seen.includes("a") && state.seen.includes("b");
  const locked =
    step === 0 &&
    (!bothSeen || metrics.viewingMs.a < 5000 || metrics.viewingMs.b < 5000);
  const lockedHint = bothSeen ? text.timedHint : text.lockedHint;
  const questionNumber = step === 1 ? 2 : step === 2 ? 3 : 1;
  const questionVariant = ["question--vote", "question--rating", "question--origin"][questionNumber - 1];
  const nextDisabled =
    pending ||
    (step === 0 && (locked || enjoyment === "")) ||
    (step === 1 && (leftScore === null || rightScore === null)) ||
    (step === 2 && origin === "");

  const handleTab = (next: SiteTab) => {
    setTab(next);
    if (next !== tab)
      setState((previous) => ({
        ...previous,
        seen: [...new Set([...previous.seen, next])],
        metrics: {
          ...previous.metrics,
          tabSwitches: previous.metrics.tabSwitches + 1,
        },
      }));
  };

  const handleEnjoy = (value: Enjoyment) => {
    if (locked) {
      setHintKey((current) => (current === value ? null : value));
      return;
    }
    setEnjoyment(value);
  };

  // From pair 2 on the helper line sits behind an info icon; each opening is recorded.
  const handleHelp = () => {
    if (hintKey === "help") {
      setHintKey(null);
      return;
    }
    setHintKey("help");
    setState((previous) => ({
      ...previous,
      metrics: {
        ...previous.metrics,
        helpOpens: [
          ...(previous.metrics.helpOpens ?? []),
          { question: questionNumber, at: new Date().toISOString() },
        ].slice(-50),
      },
    }));
  };

  const handleToggleTag = (row: keyof ReasonTags, tag: ReasonTag) => {
    setState((previous) => {
      const current = previous.tags;
      const list = current[row];
      const next = list.includes(tag)
        ? list.filter((item) => item !== tag)
        : [...list, tag];
      return { ...previous, tags: { ...current, [row]: next } };
    });
  };

  const handleNext = async () => {
    if (nextDisabled) return;
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    if (!enjoyment || leftScore === null || rightScore === null || !origin)
      return;
    setPending(true);
    setError("");
    const result = await submitPair({
      siteType: pair.siteType,
      enjoyment,
      familiarityLeft: leftScore,
      familiarityRight: rightScore,
      chineseModelSide: origin,
      reason: note,
      reasonTags: tags,
      reasonOther: other,
      metrics,
      marks,
    });
    if (result?.error) {
      setError(result.error === copy.en.timedHint ? text.timedHint : text.storeUnavailable);
      setPending(false);
    } else {
      clearDraft();
    }
  };

  const handleFinishTour = (skipped = true) => {
    if (!pair.tourDone && !state.tourDone) {
      setState((previous) => ({ ...previous, tourDone: true }));
      void fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metadata: {
            tourDone: true,
            tourSkipped: skipped,
            screen: { width: innerWidth, height: innerHeight },
            browser: navigator.userAgent,
          },
        }),
      });
    }
    setTourStep(null);
    setMeasuredSpot(null);
    if (showTour) router.replace("/compare");
  };

  useEffect(() => {
    if (hintKey === null) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !(event.target instanceof Element) ||
            !event.target.closest(".answer.is-locked, .help-tip")
      )
        setHintKey(null);
    };
    // Clicks inside a website iframe never reach this document; they blur the window instead.
    const dismiss = () => setHintKey(null);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("blur", dismiss);
    };
  }, [hintKey]);

  useEffect(() => {
    if (tourStep === null) return;
    const target =
      tourStep === 0 ? "switch" : tourStep === 1 ? "website" : "dock";
    const survey = surveyRef.current;
    const node = survey?.querySelector(`[data-tour="${target}"]`);
    if (!survey || !(node instanceof HTMLElement)) return;
    // The tabs get breathing room inside the ring; the website and dock already fill their space.
    const pad = tourStep === 0 ? 8 : 0;
    const update = () => {
      const surveyRect = survey.getBoundingClientRect();
      const rect = node.getBoundingClientRect();
      const top = rect.top - surveyRect.top - survey.clientTop;
      // Keep the ring and its white outline inside the comparison container.
      const padY = Math.max(0, Math.min(pad, top - 2));
      setMeasuredSpot({
        step: tourStep,
        top: top - padY,
        left: rect.left - surveyRect.left - survey.clientLeft - pad,
        width: rect.width + pad * 2,
        height: rect.height + padY * 2,
      });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [tourStep, step]);

  const tourCardStyle = (): CSSProperties => {
    if (!spot || tourStep === null) return { visibility: "hidden" };
    if (tourStep === 0) {
      return {
        top: spot.top + spot.height + 18,
        left: spot.left + spot.width / 2,
        transform: "translateX(-50%)",
      };
    }
    if (tourStep === 1) {
      return {
        top: spot.top + spot.height / 2,
        right: 16,
        transform: "translateY(-50%)",
      };
    }
    return {
      top: spot.top - 18,
      right: 16,
      transform: "translateY(-100%)",
    };
  };

  useEffect(() => {
    if (!ready) return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.data?.kind !== "study:page")
        return;
      const side =
        event.source === frames.current.a?.contentWindow
          ? "a"
          : event.source === frames.current.b?.contentWindow
            ? "b"
            : null;
      if (
        !side ||
        typeof event.data.page !== "string" ||
        !event.data.page.startsWith(
          `/s/${side === "a" ? pair.leftId : pair.rightId}`,
        )
      )
        return;
      setLoaded((previous) => ({ ...previous, [side]: true }));
      setFailed((previous) => ({ ...previous, [side]: false }));
      setState((previous) => ({
        ...previous,
        metrics: {
          ...previous.metrics,
          currentPage: {
            ...previous.metrics.currentPage,
            [side]: event.data.page,
          },
          pages: {
            ...previous.metrics.pages,
            [side]: [
              ...new Set([...previous.metrics.pages[side], event.data.page]),
            ].slice(0, 200),
          },
          scroll: {
            ...previous.metrics.scroll,
            [side]: {
              x: Number(event.data.x) || 0,
              y: Number(event.data.y) || 0,
            },
          },
          brokenImages: {
            ...previous.metrics.brokenImages,
            [event.data.page]: Math.max(
              0,
              Number(event.data.brokenImages) || 0,
            ),
          },
        },
      }));
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [ready, pair.leftId, pair.rightId, setState]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      (["a", "b"] as const).forEach((side) => {
        if (loaded[side]) return;
        setFailed((previous) => ({ ...previous, [side]: true }));
        setState((previous) => ({
          ...previous,
          metrics: {
            ...previous.metrics,
            loadFailures: [
              ...previous.metrics.loadFailures,
              {
                side,
                page: `/s/${side === "a" ? pair.leftId : pair.rightId}/`,
                at: new Date().toISOString(),
              },
            ].slice(-100),
          },
        }));
      });
    }, 15000);
    return () => clearTimeout(timer);
  }, [ready, loaded, pair.leftId, pair.rightId, setState]);
  const progress = ((pair.pairIndex + 1) / pair.pairCount) * 100;
  const tourInstructions =
    tourStep === null ? null : text.tourSteps[tourStep].copy;
  const helperText = [text.enjoyHelp, text.familiarHelp, text.originHelp][
    questionNumber - 1
  ];
  const helperVisible = pair.pairIndex === 0;

  return (
    <StudyShell locale={pair.locale} lockHistory>
      <div
        ref={surveyRef}
        className={`survey survey--dock survey--stacked${marking ? " is-marking" : ""}`}
      >
        <header className="survey-header">
          <div className="progress">
            <span>{text.progress(pair.pairIndex + 1, pair.pairCount)}</span>
            <div
              className="progress-track"
              role="progressbar"
              aria-label={text.progress(pair.pairIndex + 1, pair.pairCount)}
              aria-valuemin={0}
              aria-valuemax={pair.pairCount}
              aria-valuenow={pair.pairIndex + 1}
            >
              <i style={{ width: `${progress}%` }} />
            </div>
          </div>
          <div
            className="site-tabs"
            role="tablist"
            aria-label={text.siteTabs}
            data-tour="switch"
          >
            {(["a", "b"] as SiteTab[]).map((site) => (
              <button
                key={site}
                type="button"
                role="tab"
                disabled={!ready}
                aria-selected={tab === site}
                className={tab === site ? "site-tab is-active" : "site-tab"}
                onClick={() => handleTab(site)}
              >
                {site === "a" ? text.websiteA : text.websiteB}
              </button>
            ))}
          </div>
          {details ? (
            <SiteDetailsToggle
              site={details[tab === "a" ? pair.leftId : pair.rightId]}
              label={tab === "a" ? text.websiteA : text.websiteB}
            />
          ) : null}
          <FullScreenButton enter={text.fullScreen} exit={text.exitFullScreen} />
        </header>
        {marking ? (
          <WebsiteAnnotations
            locale={pair.locale}
            side={tab}
            frames={frames}
            existing={marks}
            onCancel={() => setMarking(false)}
            onDone={(newMarks) => {
              setState((previous) => ({
                ...previous,
                marks: [...previous.marks, ...newMarks],
              }));
              setMarking(false);
            }}
          />
        ) : null}
        <div className="preview-wrap" data-tour="website">
          <div className="preview-frame">
            {ready
              ? (["a", "b"] as const).map((side) => (
                  <WebsiteFrame
                    key={side}
                    frameRef={(node) => {
                      frames.current[side] = node;
                    }}
                    title={side === "a" ? text.websiteA : text.websiteB}
                    src={
                      state.metrics.currentPage?.[side] ||
                      `/s/${side === "a" ? pair.leftId : pair.rightId}/`
                    }
                    className={
                      tab === side ? "preview-site" : "preview-site is-hidden"
                    }
                    hidden={tab !== side}
                    onLoad={(event) => {
                      event.currentTarget.contentWindow?.postMessage(
                        { kind: "study:scroll", ...state.metrics.scroll[side] },
                        location.origin,
                      );
                    }}
                  />
                ))
              : null}
            {!ready || !loaded[tab] || failed[tab] ? (
              <div className="website-loading" role="status">
                <p>{failed[tab] ? text.loadFailed : text.loading}</p>
                {failed[tab] ? (
                  <button
                    type="button"
                    className="quiet-button"
                    onClick={() => {
                      setFailed((previous) => ({ ...previous, [tab]: false }));
                      const frame = frames.current[tab];
                      if (frame) frame.src = frame.src;
                      setLoaded((previous) => ({ ...previous, [tab]: false }));
                    }}
                  >
                    {text.reload}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        {step === 3 &&
        enjoyment &&
        leftScore !== null &&
        rightScore !== null &&
        origin ? (
          <Reasons
            locale={pair.locale}
            enjoyment={enjoyment}
            leftScore={leftScore}
            rightScore={rightScore}
            origin={origin}
            tags={tags}
            other={other}
            marks={marks}
            lastPair={pair.pairIndex === pair.pairCount - 1}
            onOther={(row, value) =>
              setState((previous) => ({
                ...previous,
                other: { ...previous.other, [row]: value },
              }))
            }
            onMark={() => setMarking(true)}
            onBack={() => setStep(2)}
            note={note}
            pending={pending}
            error={error}
            onToggle={handleToggleTag}
            onNote={setNote}
            onNext={handleNext}
          />
        ) : (
          <section
            className={`question question--dock question--stacked question--comparison ${questionVariant}`}
            data-tour="dock"
          >
            <div className="question-heading">
              <div className="eyebrow">{text.questionOf(questionNumber)}</div>
              <div className="question-copy">
                {questionNumber === 1 ? text.enjoyQuestion : null}
                {questionNumber === 2 ? text.familiarity : null}
                {questionNumber === 3 ? text.origin : null}
                {helperVisible ? null : (
                  <HelpTip
                    key={questionNumber}
                    label={text.showHelp}
                    help={helperText}
                    open={hintKey === "help"}
                    onToggle={handleHelp}
                  />
                )}
              </div>
              {helperVisible ? <p className="helper">{helperText}</p> : null}
            </div>
            <div className="answer-column">
              {questionNumber === 1 ? (
                <div className="vote-choices" role="radiogroup" aria-label={text.enjoyQuestion}>
                  <div className="primary-answers">
                    {(
                      [
                        ["left", text.enjoyA],
                        ["both", text.enjoyBoth],
                        ["neither", text.enjoyNeither],
                        ["right", text.enjoyB],
                      ] as const
                    ).map(([value, label]) => (
                      <Choice
                        key={value}
                        label={label}
                        hint={lockedHint}
                        selected={enjoyment === value}
                        locked={locked}
                        hinted={hintKey === value}
                        onChoose={() => handleEnjoy(value)}
                      />
                    ))}
                  </div>
                  <div className="secondary-row">
                    <span className="or-label">{text.or}</span>
                    <Choice
                      label={text.tooDifferent}
                      hint={lockedHint}
                      selected={enjoyment === "too_different"}
                      locked={locked}
                      hinted={hintKey === "too_different"}
                      secondary
                      onChoose={() => handleEnjoy("too_different")}
                    />
                  </div>
                </div>
              ) : null}
              {questionNumber === 2 ? (
                <div className="ratings">
                  <Rating
                    label={text.websiteA}
                    value={leftScore}
                    low={text.notAtAll}
                    high={text.veryMuch}
                    onChange={setLeftScore}
                  />
                  <Rating
                    label={text.websiteB}
                    value={rightScore}
                    low={text.notAtAll}
                    high={text.veryMuch}
                    onChange={setRightScore}
                  />
                </div>
              ) : null}
              {questionNumber === 3 ? (
                <div
                  className="origin-answers"
                  role="radiogroup"
                  aria-label={text.origin}
                >
                  <Choice
                    label={text.websiteA}
                    selected={origin === "left"}
                    onChoose={() => setOrigin("left")}
                  />
                  <Choice
                    label={text.websiteB}
                    selected={origin === "right"}
                    onChoose={() => setOrigin("right")}
                  />
                  <span className="or-label">{text.or}</span>
                  <Choice
                    label={text.cantDecide}
                    selected={origin === "unsure"}
                    secondary
                    onChoose={() => setOrigin("unsure")}
                  />
                </div>
              ) : null}
              {questionNumber > 1 ? (
                <button
                  type="button"
                  className="study-back"
                  onClick={() => setStep(step - 1)}
                >
                  <span aria-hidden="true">←</span> {text.back}
                </button>
              ) : null}
              <button
                type="button"
                className="next-button"
                disabled={nextDisabled}
                onClick={handleNext}
              >
                {pending ? text.saving : text.next}
                <span aria-hidden="true">→</span>
              </button>
            </div>
            {error || saveError ? (
              <p className="study-error" role="alert">
                {error || text.storeUnavailable}
              </p>
            ) : null}
          </section>
        )}
        {ready && tourStep !== null ? (
          <div className="tour-layer">
            <div
              className="tour-scrim"
              style={
                spot
                  ? {
                      clipPath: `path(evenodd, "M-9999 -9999 H99999 V99999 H-9999 Z ${roundedRectPath(spot, tourStep === 2 ? [12, 12, 12, 12] : [14, 14, 14, 14])}")`,
                    }
                  : undefined
              }
            />
            {spot ? (
              <div
                key={tourStep}
                className="tour-ring"
                style={{
                  top: spot.top,
                  left: spot.left,
                  width: spot.width,
                  height: spot.height,
                  borderRadius: tourStep === 2 ? 12 : 14,
                  boxSizing: "border-box",
                }}
              />
            ) : null}
            <div
              className={`tour-card tour-card--step-${tourStep + 1}`}
              style={tourCardStyle()}
              role="dialog"
              aria-labelledby="tour-title"
              aria-describedby="tour-progress tour-description"
            >
              <div className="tour-header">
                <span className="tour-label">{text.tourLabel}</span>
                <span id="tour-progress" className="sr-only" aria-live="polite">
                  {text.tourCount(tourStep + 1, text.tourSteps.length)}
                </span>
                <div className="tour-progress" aria-hidden="true">
                  {text.tourSteps.map(({ title }, index) => (
                    <span
                      key={title}
                      data-state={
                        index < tourStep ? "complete" : index === tourStep ? "current" : "upcoming"
                      }
                    />
                  ))}
                </div>
              </div>
              <h2 id="tour-title">{text.tourSteps[tourStep].title}</h2>
              <p id="tour-description">
                {typeof tourInstructions === "string" || tourInstructions === null ? (
                  tourInstructions
                ) : (
                  <>
                    {tourInstructions[0]}
                    <strong>{text.websiteA}</strong>
                    {tourInstructions[1]}
                    <strong>{text.websiteB}</strong>
                    {tourInstructions[2]}
                  </>
                )}
              </p>
              <div className="tour-actions">
                <button type="button" onClick={() => handleFinishTour()}>
                  {text.tourSkip}
                </button>
                <div className="tour-navigation">
                  {tourStep > 0 ? (
                    <button
                      type="button"
                      className="tour-back"
                      onClick={() => setTourStep(tourStep - 1)}
                    >
                      {text.back}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="tour-next"
                    onClick={() =>
                      tourStep === 2
                        ? handleFinishTour(false)
                        : setTourStep(tourStep + 1)
                    }
                  >
                    {tourStep === 2 ? text.tourStart : text.tourNext}
                    {tourStep === 2 ? <span aria-hidden="true">→</span> : null}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </StudyShell>
  );
};

// Testing aid: shows which model and prompt language made the website on screen.
const SiteDetailsToggle = ({
  site,
  label,
}: {
  site?: SiteDetails[string];
  label: string;
}) => {
  const [open, setOpen] = useState(false);
  const language =
    site?.promptLanguage === "zh"
      ? "Chinese prompt"
      : site?.promptLanguage === "en"
        ? "English prompt"
        : "Prompt language not recorded";
  return (
    <div className="site-details">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Hide details" : "Show details"}
      </button>
      <form action={restartStudy}>
        <button type="submit">Start over</button>
      </form>
      {open ? (
        <span>
          {label} · {site?.model.replace(/ \((English|Chinese) prompt\)$/, "") ?? "Unknown model"} · {language}
        </span>
      ) : null}
    </div>
  );
};

const subscribeFullScreen = (notify: () => void) => {
  document.addEventListener("fullscreenchange", notify);
  return () => document.removeEventListener("fullscreenchange", notify);
};
const subscribeNever = () => () => {};

// Hidden when the browser does not allow full screen. Esc exits through the browser itself.
const FullScreenButton = ({ enter, exit }: { enter: string; exit: string }) => {
  const active = useSyncExternalStore(
    subscribeFullScreen,
    () => document.fullscreenElement !== null,
    () => false,
  );
  const supported = useSyncExternalStore(
    subscribeNever,
    () => document.fullscreenEnabled === true,
    () => false,
  );
  const [blocked, setBlocked] = useState(false);
  if (!supported || blocked) return null;
  const Icon = active ? Minimize : Maximize;
  return (
    <button
      type="button"
      className="fullscreen-button"
      onClick={() => {
        const change = active
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen();
        change.catch(() => setBlocked(true));
      }}
    >
      <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
      {active ? exit : enter}
    </button>
  );
};

const HelpTip = ({
  label,
  help,
  open,
  onToggle,
}: {
  label: string;
  help: string;
  open: boolean;
  onToggle: () => void;
}) => {
  const tipId = useId();
  return (
    <button
      type="button"
      className="help-tip"
      aria-label={label}
      aria-expanded={open}
      aria-describedby={open ? tipId : undefined}
      onClick={onToggle}
    >
      <Info size={16} strokeWidth={1.6} aria-hidden="true" />
      {open ? (
        <span id={tipId} className="locked-hint" role="tooltip">
          {help}
        </span>
      ) : null}
    </button>
  );
};

const Choice = ({
  label,
  selected,
  locked = false,
  hinted = false,
  secondary = false,
  hint = "",
  onChoose,
}: {
  label: string;
  selected: boolean;
  locked?: boolean;
  hinted?: boolean;
  secondary?: boolean;
  hint?: string;
  onChoose: () => void;
}) => {
  const hintId = useId();
  const className = [
    "answer",
    secondary ? "secondary-answer" : "",
    selected ? "is-selected" : "",
    locked ? "is-locked" : "",
    hinted ? "is-hint" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={className}
      role="radio"
      aria-label={label}
      aria-checked={selected}
      aria-disabled={locked}
      aria-describedby={locked && hinted ? hintId : undefined}
      onClick={onChoose}
    >
      <span className="radio" />
      {label}
      {locked ? (
        <span id={hintId} className="locked-hint" role="tooltip">
          {hint}
        </span>
      ) : null}
    </button>
  );
};

const Rating = ({
  label,
  value,
  low,
  high,
  onChange,
}: {
  label: string;
  value: number | null;
  low: string;
  high: string;
  onChange: (value: number) => void;
}) => (
  <div className="rating-row">
    <strong>{label}</strong>
    <div className="scale-wrap">
      <span>{low}</span>
      <div className="scale" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            type="button"
            role="radio"
            aria-checked={value === score}
            className={value === score ? "is-selected" : ""}
            onClick={() => onChange(score)}
          >
            {score}
          </button>
        ))}
      </div>
      <span>{high}</span>
    </div>
  </div>
);

const Reasons = ({
  locale,
  enjoyment,
  leftScore,
  rightScore,
  origin,
  tags,
  other,
  marks,
  lastPair,
  onOther,
  onMark,
  onBack,
  note,
  pending,
  error,
  onToggle,
  onNote,
  onNext,
}: {
  locale: CurrentPair["locale"];
  enjoyment: Enjoyment;
  leftScore: number;
  rightScore: number;
  origin: OriginChoice;
  tags: ReasonTags;
  other: ReasonOther;
  marks: WebsiteMark[];
  lastPair: boolean;
  onOther: (row: keyof ReasonOther, value: string) => void;
  onMark: () => void;
  onBack: () => void;
  note: string;
  pending: boolean;
  error: string;
  onToggle: (row: keyof ReasonTags, tag: ReasonTag) => void;
  onNote: (value: string) => void;
  onNext: () => void;
}) => {
  const text = copy[locale];
  const rows = reasonPrompts(locale, enjoyment, leftScore, rightScore, origin);

  return (
    <section
      className="question question--dock question--stacked reasons-dock"
      data-tour="dock"
    >
      <div className="question-heading reasons-heading">
        <div className="eyebrow">
          {text.reasonsEyebrow}{" "}
          <span className="optional-label">{text.reasonsOptional}</span>
        </div>
        <div className="question-copy">{text.reasonsTitle}</div>
        <p className="helper">{text.reasonsHelp}</p>
      </div>
      <div className="reason-rows">
        {rows.map((row) => (
          <div className="reason-row" key={row.id}>
            <div className="reason-context">
              <span>{row.reminder}</span>
              <strong>{row.prompt}</strong>
            </div>
            <div className="reason-tags">
              {text.reasonTags.map((tag) => {
                const selected = tags[row.id].includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    className={selected ? "is-selected" : ""}
                    aria-pressed={selected}
                    onClick={() => onToggle(row.id, tag.id)}
                  >
                    <span className="chip-checkbox" aria-hidden="true" />
                    {tag.label}
                  </button>
                );
              })}
            </div>
            {tags[row.id].includes("other") ? (
              <input
                className="reason-other"
                aria-label={`${row.prompt} ${text.describe}`}
                placeholder={text.describe}
                maxLength={200}
                value={other[row.id]}
                onChange={(event) => onOther(row.id, event.target.value)}
              />
            ) : null}
          </div>
        ))}
      </div>
      <div className="reasons-footer">
        <label>
          <span>{text.reasonsNote}</span>
          <input
            maxLength={1000}
            value={note}
            placeholder={text.reasonsPlaceholder}
            onChange={(event) => onNote(event.target.value)}
          />
        </label>
        <button type="button" className="reasons-mark" onClick={onMark}>
          <Pencil size={14} aria-hidden="true" />
          {text.mark}
        </button>
        <button type="button" className="study-back" disabled={pending} onClick={onBack}>
          <span aria-hidden="true">←</span> {text.back}
        </button>
        <button
          type="button"
          className="next-button"
          disabled={pending}
          onClick={onNext}
        >
          {pending ? text.saving : lastPair ? text.lastStep : text.nextPair}
          <span aria-hidden="true">→</span>
        </button>
      </div>
      {marks.length ? (
        <div className="annotation-list">
          {marks.map((mark) => (
            <span
              key={mark.id}
              title={`${text.savedMarks} ${mark.side.toUpperCase()} ${mark.note}`}
            >
              <Image
                unoptimized
                width={92}
                height={54}
                src={`/api/study/marks/${mark.id}`}
                alt={`${mark.side.toUpperCase()} ${mark.note}`}
              />
            </span>
          ))}
        </div>
      ) : null}
      {error ? (
        <p className="study-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
};

function WebsiteFrame({
  src,
  title,
  className,
  hidden,
  frameRef,
  onLoad,
}: {
  src: string;
  title: string;
  className: string;
  hidden: boolean;
  frameRef: (node: HTMLIFrameElement | null) => void;
  onLoad: (event: React.SyntheticEvent<HTMLIFrameElement>) => void;
}) {
  const [initialSrc] = useState(src);
  const restored = useRef(false);
  return (
    <iframe
      ref={frameRef}
      src={initialSrc}
      title={title}
      className={className}
      aria-hidden={hidden}
      sandbox="allow-scripts allow-same-origin"
      onLoad={(event) => {
        if (!restored.current) {
          restored.current = true;
          onLoad(event);
        }
      }}
    />
  );
}
