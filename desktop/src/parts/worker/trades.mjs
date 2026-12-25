/** Which of the approved descriptions of a trade (E-32) is that of an agent. An agent without one says so. */
const TRADES = Object.freeze({
  'requirements-analyst': 'analyst', 'context-broker': 'context', 'solution-architect': 'architect', 'e2e-engineer': 'tester', 'appsec-reviewer': 'security',
  'technical-writer': 'writer', 'ux-architect': 'experience', 'security-architect': 'threats', 'test-strategist': 'strategist', 'cost-engineer': 'cost',
  'privacy-engineer': 'privacy', 'release-engineer': 'release',
  'angular-engineer': 'developer', 'fastapi-engineer': 'developer', 'python-engineer': 'developer', 'spring-engineer': 'developer',
});

/** Null for an agent of another plugin: with the same name it can be another trade. */
export function tradeOf(agent) {
  const [, name] = /^emberdoor-[a-z]+:(.+)$/.exec(agent ?? '') ?? [];
  return name !== undefined && Object.hasOwn(TRADES, name) ? TRADES[name] : null;
}
