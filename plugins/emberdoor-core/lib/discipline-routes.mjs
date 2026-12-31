/**
 * One line that names the discipline a request calls for (ROADMAP M93, REQ-SP-010). Words are matched against
 * data/discipline-routes.json: no model, no network, the same bytes for the same request. It is a hint, and it can be wrong:
 * evals/discipline-routing/run.mjs prints how often on a committed set. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'discipline-routes.json');
export const PLUGIN = 'emberdoor-workflow';
/** Characters of the request that are read, and the most the line may add to the context. */
export const READ = 1000;
export const HINT_MAX = 240;

/**
 * `\b` and `\w` know no accented letter, so "dà" would have no end. Request and patterns are both rewritten with the base
 * letter and one `_` for each accent, "da_": still a word of its own, and not the word "da". Patterns that know every
 * letter say the same and took 125 ms to compile, at each prompt (review of 2026-12-31).
 */
const folded = (s) => s.normalize('NFD').replace(/\p{M}/gu, '_');

export function loadRoutes(file = FILE) {
  const all = (list) => (list ?? []).map((p) => new RegExp(folded(p), 'i'));
  return JSON.parse(fs.readFileSync(file, 'utf8')).routes.map((r) => ({ skill: r.skill, why: r.why, any: all(r.any), not: all(r.not) }));
}

/** The first route the request matches, or null. Code blocks and quoted output are not the request. */
export function routeOf(prompt, routes = loadRoutes()) {
  const text = folded(String(prompt).replace(/```[\s\S]*?(?:```|$)/g, ' ').slice(0, 2 * READ).normalize('NFC').slice(0, READ)).replace(/[’]/g, "'").replace(/\s+/g, ' ');
  // A command such as /review already names what it wants.
  if (/^\s*\//.test(text)) return null;
  return routes.find((r) => r.any.some((p) => p.test(text)) && !r.not.some((p) => p.test(text))) ?? null;
}

/** The line for a request, or ''. `enabled`: the set of enabled plugins; a skill that is not there is never named. */
export function routingHint(prompt, { routing, enabled }) {
  if (routing !== 'on' || !enabled?.has(PLUGIN)) return '';
  const route = routeOf(prompt);
  return route ? `Emberdoor hint: ${route.why}, so \`${PLUGIN}:${route.skill}\` may fit this request. Ignore this if it does not.` : '';
}
