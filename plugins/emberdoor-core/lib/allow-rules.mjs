/**
 * Permissions a person already gave, carried over to the present name of the product.
 *
 * Each allow rule on something of ours gives exactly one rule under the present name, with the same
 * wildcards, for the same settings file; the old one stays. Nothing here writes: lib/migrate.mjs
 * does, only with --apply, only started by a person.
 *
 * A deny or ask rule under a former name must still win over the copy. One that gets no twin under
 * the present name (it is in a file we do not write, or is a pattern we cannot translate) would
 * stop applying where the copy starts, so the copies of its kind are held back and the reason is
 * printed.
 *
 * Pure functions on rule lists; lib/names.mjs holds the names.
 */
import { PRODUCT_NAMES, ruleNamed } from './names.mjs';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** Rules of one kind that need a twin under the present name, without the twins already there. */
export function missingRules(permissions, kind, product) {
  const list = strings(permissions?.[kind]);
  return [...new Set(list.map((r) => ruleNamed(product, r)))].filter((r) => !list.includes(r));
}

/** `permissions` with the missing rules of `kinds` added at the end of each list. */
export function withTwins(permissions, kinds, product, keep = () => true) {
  if (!isObj(permissions)) return permissions;
  const added = kinds.map((k) => [k, missingRules(permissions, k, product).filter(keep)]).filter(([, r]) => r.length);
  return { ...permissions, ...Object.fromEntries(added.map(([k, r]) => [k, [...permissions[k], ...r]])) };
}

const FAMILY = { PowerShell: 'Bash', Task: 'Agent' };

/** What a rule is about: mcp, or the tool before the bracket, with two spellings of one tool joined. */
export function ruleFamily(rule) {
  if (/^mcp__/i.test(rule)) return 'mcp';
  const tool = /^[^(]*/.exec(rule)[0].trim();
  return FAMILY[tool] ?? tool;
}

const spellsFormer = (rule, product) => PRODUCT_NAMES.some((n) => n !== product && rule.toLowerCase().includes(n));

/**
 * The deny and ask rules under a former name that no rule under the present name stands beside:
 * [{ file, kind, rule }]. `sources` is [{ file, permissions, written }], where `written` says that
 * the migration adds the missing twins there.
 */
export function looseRules(sources, product) {
  return sources.flatMap(({ file, permissions, written }) => ['deny', 'ask'].flatMap((kind) => {
    const list = strings(permissions?.[kind]);
    return list.filter((r) => spellsFormer(r, product)).filter((r) => {
      const twin = ruleNamed(product, r);
      return twin === r || spellsFormer(twin, product) || !(written || list.includes(twin));
    }).map((rule) => ({ file, kind, rule }));
  }));
}

/** The rule that holds back the copy `rule`, or undefined. A bare tool name covers its whole family. */
export function heldBackBy(rule, loose) {
  return loose.find((l) => ruleFamily(l.rule) === ruleFamily(rule));
}

/** Allow rules that spell a former name and have no equivalent: a path, or a pattern of its own. */
export function untranslated(permissions, product) {
  return strings(permissions?.allow).filter((r) => spellsFormer(r, product) && ruleNamed(product, r) === r);
}
