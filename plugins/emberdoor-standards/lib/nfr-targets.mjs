/**
 * Does a requirement.v1 artifact say how much, or only how? A target is a number with a unit or a comparison, or a
 * named level of a published standard. The rule is the one of the requirements-analyst agent, as far as words can show it.
 * Node standard library only.
 */
const NUMBER = String.raw`(?:\d+(?:[ .,]\d+)*|zero|one|two|three|four|five|six|seven|eight|nine|ten)`;
const COMPARISON = String.raw`(?:<=?|>=?|≤|≥|at most|at least|no more than|no less than|no fewer than|not more than|not less than|less than|fewer than|more than|under|below|above|within|up to|exactly|a maximum of|a minimum of)`;
const UNIT = String.raw`(?:%|percent|ms|s|sec|seconds?|min|minutes?|h|hours?|days?|weeks?|months?|years?|[kmgt]i?b|bytes?|req/s|requests?|rps|tps|qps|hz|sessions?|users?|errors?|violations?|failures?|findings?|steps?|clicks?|retries|times)`;
const TARGETS = [
  new RegExp(String.raw`(?<!\w)${COMPARISON}\s*${NUMBER}(?!\w)`, 'i'),
  new RegExp(String.raw`(?<![\w.])${NUMBER}\s*${UNIT}(?!\w)`, 'i'),
  /(?<!\w)zero\s+\w+/i,
  /(?<!\w)level\s+(?:a{1,3}|\d)(?!\w)/i,
];

export const hasTarget = (text) => TARGETS.some((t) => t.test(String(text ?? '')));

/** The title and what must follow. The condition does not count: a load is not a result. */
const promised = (r) => [r.title, ...(Array.isArray(r.acceptanceCriteria) ? r.acceptanceCriteria : []).map((c) => c?.then)];

/** Every requirement.v1 in a parsed file: one artifact or a list of them. */
export const requirementsIn = (value) => (Array.isArray(value) ? value : [value]).filter((v) => v !== null && typeof v === 'object' && v.schema === 'requirement.v1');

export const isNonFunctional = (r) => r.kind === 'non-functional';
export const withoutTarget = (r) => !promised(r).some(hasTarget);
