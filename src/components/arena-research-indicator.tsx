import { researchExpectations } from "@/lib/arena/research-expectations";

export function ArenaResearchIndicator({ measure }: { measure: string }) {
  const expectation = researchExpectations[measure];
  return <details className="research-indicator">
    <summary className={expectation ? "research-indicator-label has-direction" : "research-indicator-label"}>
      {expectation ? `${expectation.direction === "china" ? "Chinese" : "Western"} websites ↑ · tentative` : "No established direction"}<span aria-hidden="true"> ⓘ</span>
    </summary>
    <div className="research-indicator-info">{expectation ? <><p>{expectation.explanation}</p><p>These studies examined websites, not model developers. This does not establish an expected result for AI models.</p><a href={expectation.source} target="_blank" rel="noreferrer">{expectation.title} ↗</a></> : <p>We have not verified a directional prediction for this exact measure. Task, audience, prompt and site type may affect the result.</p>}</div>
  </details>;
}
