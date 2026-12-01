// Runs axe-core (already loaded on the page) and returns a compact result. Shared by the Arena worker (render.mjs)
// and research/measures/measure_accessibility.py so both datasets are checked with the same rules and settings.
async function runAxe() {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
  const results = await axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations", "incomplete", "passes"] });
  const compact = (rule) => ({
    id: rule.id,
    impact: rule.impact,
    // "wcag" = a WCAG A or AA success criterion; otherwise an axe best-practice rule.
    wcag: rule.tags.some((tag) => /^wcag2/.test(tag)),
    nodes: rule.nodes.length,
  });
  return {
    axe_version: axe.version,
    violations: results.violations.map(compact),
    incomplete: results.incomplete.map(compact),
    passed_rules: results.passes.length,
    passed_wcag_rules: results.passes.filter((rule) => rule.tags.some((tag) => /^wcag2/.test(tag))).length,
  };
}
