/**
 * Permissions a person already gave, carried over to the present name of the product.
 *
 * Each allow rule on something of ours gives exactly one rule under the present name, with the same
 * wildcards, for the same settings file; the old one stays. Nothing here writes: lib/migrate.mjs
 * does, only with --apply, only started by a person.
 *
 * Nobody may end up with more freedom than before. A deny or ask rule stops applying where a copied
 * allow starts, unless it is carried over too. So an allow rule is copied only when every deny and
 * ask rule of every settings file is either carried over in full or proven unable to match a call
 * the allow rule matches. Where that cannot be proven, for a pattern or a file nobody can read,
 * nothing is copied and the reason is printed.
 *
 * Pure functions on rule lists; lib/names.mjs holds the names.
 */
import { OWN_PLUGINS, PRODUCT_NAMES, ruleNamed, spellsOwnName } from './names.mjs';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const STRICT = ['deny', 'ask'];

/* ------------------------------------------------------------------ equivalents */

/**
 * The rules of one kind that need a twin under the present name: [{ rule, twin }], without the
 * twins already there. `server` says that the project's own server under one of our names is ours.
 */
export function missingTwins(permissions, kind, product, { server = false } = {}) {
  const list = strings(permissions?.[kind]);
  const pairs = list.map((rule) => ({ rule, twin: ruleNamed(product, rule, { server }) })).filter(({ twin }) => !list.includes(twin));
  return pairs.filter(({ twin }, i) => pairs.findIndex((p) => p.twin === twin) === i);
}

/** `permissions` with the missing twins of `kinds` added at the end of each list. */
export function withTwins(permissions, kinds, product, { server = false, keep = () => true } = {}) {
  if (!isObj(permissions)) return permissions;
  const added = kinds.map((k) => [k, missingTwins(permissions, k, product, { server }).map((p) => p.twin).filter(keep)]).filter(([, r]) => r.length);
  return { ...permissions, ...Object.fromEntries(added.map(([k, r]) => [k, [...permissions[k], ...r]])) };
}

/* ------------------------------------------------------------ can two rules meet? */

const MAX_STEPS = 1_000_000;

/** Is there one text that both patterns match? `*` is any text. Too long to tell counts as yes. */
function patternsMeet(p, q) {
  if ((p.length + 1) * (q.length + 1) > MAX_STEPS) return true;
  // meets[j]: the rest of p from i and the rest of q from j have a text in common.
  let below = [];
  for (let i = p.length; i >= 0; i -= 1) {
    const row = new Array(q.length + 1);
    for (let j = q.length; j >= 0; j -= 1) {
      const starP = p[i] === '*';
      const starQ = q[j] === '*';
      if (i === p.length && j === q.length) row[j] = true;
      else if (starP && (below[j] || (j < q.length && row[j + 1]))) row[j] = true;
      else if (starQ && (row[j + 1] || (i < p.length && below[j]))) row[j] = true;
      else row[j] = i < p.length && j < q.length && !starP && !starQ && p[i] === q[j] && below[j + 1];
    }
    below = row;
  }
  return below[0];
}

// Two spellings of one tool: a rule for either may cover the other.
const SAME_TOOL = [['bash', 'powershell'], ['agent', 'task']];
// Claude Code reads `Tool(name:value)` as a rule on that input field, whatever the call is about.
const FIELD = /^(?:args|command|description|isolation|model|mode|name|prompt|run_in_background|skill|subagent_type|team_name|timeout|dangerouslydisablesandbox)\s*:(?!\*$)/;

/**
 * A rule as patterns for its tool and its content, never narrower than Claude Code reads them: any
 * sign that could be a wildcard, an escape or a field counts as "any text".
 */
function patternsOf(rule) {
  const [, name, content = '*'] = /^([^(]*)(?:\((.*?)\)?)?\s*$/s.exec(String(rule).toLowerCase().trim()) ?? [null, '*'];
  const tool = name.trim();
  if (tool.startsWith('mcp__')) return { tools: [tool, `${tool}__*`], content: '*' };
  const loose = content.replace(/\\.|\?|\[[^\]]*\]?/gs, '*').replace(/\s+/g, ' ').trim().replace(/[ :]\*$/, '*');
  return { tools: SAME_TOOL.find((t) => t.includes(tool)) ?? [tool], content: FIELD.test(content) || loose === '' ? '*' : loose };
}

/** False only when no call can match both rules. */
export function mayTouch(a, b) {
  const [x, y] = [patternsOf(a), patternsOf(b)];
  return x.tools.some((p) => y.tools.some((q) => patternsMeet(p, q))) && patternsMeet(x.content, y.content);
}

/* ------------------------------------------------------------------ what holds back */

const formerNames = (product) => PRODUCT_NAMES.filter((n) => n !== product);
const spellsFormer = (rule, product) => formerNames(product).some((n) => rule.toLowerCase().includes(n));

/**
 * The deny and ask rules that are not carried over in full: [{ file, kind, rule }], and one
 * { file, unreadable } for each file whose rules nobody can know. `sources` is
 * [{ file, permissions, error, written }], where `written` says that the migration adds the twins.
 */
export function looseRules(sources, product, { server = false } = {}) {
  return sources.flatMap(({ file, permissions, error, written }) => {
    const odd = permissions !== undefined && (!isObj(permissions)
      || STRICT.some((k) => permissions[k] !== undefined && strings(permissions[k]).length !== permissions[k]?.length));
    if (error || odd) return [{ file, unreadable: error ?? 'holds permission rules that are not a list of texts' }];
    return STRICT.flatMap((kind) => {
      const list = strings(permissions?.[kind]);
      return list.filter((r) => {
        const twin = ruleNamed(product, r, { server });
        return twin === r || spellsFormer(twin, product) || !(written || list.includes(twin));
      }).map((rule) => ({ file, kind, rule }));
    });
  });
}

/** What holds back the copy of the allow rule `rule`, or undefined. */
export const heldBackBy = (rule, loose) => loose.find((l) => l.unreadable || mayTouch(l.rule, rule));

/** The same, in words. */
export const heldBackReason = (held) => (held.unreadable
  ? `${held.file} ${held.unreadable}, so nobody can tell what it forbids`
  : `the ${held.kind} rule ${held.rule} in ${held.file} may cover it, and has no equivalent under the present name`);

/* ------------------------------------------------------------ rules left as they are */

/** Rules that together match every call on something of ours under the name `n`, and nothing else. */
const ours = (n, server) => [
  `mcp__plugin_${n}-core_${n}__*`, ...(server ? [`mcp__${n}__*`] : []), `Bash(${n})`, `Bash(${n} ?*)`,
  ...OWN_PLUGINS.flatMap((p) => ['Skill', 'Agent'].flatMap((t) => [`${t}(${n}-${p})`, `${t}(${n}-${p}:?*)`])),
];

/**
 * Deny and ask rules that could cover something of ours under a former name and that this product
 * cannot write under the present one: a pattern, a path, a longer command. One counts as settled
 * when the person has the same rule under the present name, or another that covers it there.
 */
export function rulesToCheck(permissions, kind, product, { server = false } = {}) {
  const list = strings(permissions?.[kind]);
  const meets = (rule, n) => ours(n, server).some((o) => mayTouch(rule, o));
  const former = formerNames(product);
  return list.filter((r) => {
    if (ruleNamed(product, r, { server }) !== r) return false;
    if (!former.some((n) => spellsOwnName(r, n) || meets(r, n))) return false;
    const spelled = former.reduce((text, n) => text.replaceAll(n, product), r);
    const covered = (x) => meets(x, product) && ours(product, server).some((o) => mayTouch(x, o) && former.some((n) => mayTouch(r, o.replaceAll(product, n))));
    // A pattern that does not spell the former name may match the present one as well.
    return !(spelled !== r && list.includes(spelled)) && !list.some((x) => !spellsFormer(x, product) && covered(x));
  });
}

/** Allow rules that spell a former name and are not carried over: a path, a pattern, not ours. */
export function untranslated(permissions, product, { server = false } = {}) {
  return strings(permissions?.allow).filter((r) => spellsFormer(r, product) && ruleNamed(product, r, { server }) === r);
}
