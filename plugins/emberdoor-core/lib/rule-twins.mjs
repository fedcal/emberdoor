/**
 * A person's permission rules that name something of ours, and what becomes of them after a rename.
 *
 * Each rule has an equal under the present name (`missingTwins`). A deny or ask rule nobody can
 * translate is found by the letters of a former name in it, whole or cut by a wildcard, and shown to
 * the person: one shown too many is a line to read, one missed is a protection lost without a word.
 *
 * Pure functions on text; lib/names.mjs holds the names. lib/migrate.mjs writes the deny and ask
 * twins and prints the allow ones: the product never widens permissions on its own.
 */
import { OWN_PLUGINS, PRODUCT_NAMES, ruleNamed } from './names.mjs';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const formerNames = (product) => PRODUCT_NAMES.filter((n) => n !== product);

/** The twins `kind` still needs, once each. `server`: the project's own server with our name is ours. */
export function missingTwins(permissions, kind, product, { server = false } = {}) {
  const list = strings(permissions?.[kind]);
  return [...new Set(list.map((r) => ruleNamed(product, r, { server })))].filter((twin) => !list.includes(twin));
}

/** `permissions` with the missing twins of `kinds` added at the end of each list. */
export function withTwins(permissions, kinds, product, { server = false } = {}) {
  if (!isObj(permissions)) return permissions;
  const added = kinds.map((k) => [k, missingTwins(permissions, k, product, { server })]).filter(([, r]) => r.length);
  return { ...permissions, ...Object.fromEntries(added.map(([k, r]) => [k, [...permissions[k], ...r]])) };
}

/* ------------------------------------------------------------ former names in a text */

const OWN = OWN_PLUGINS.join('|');

/** Does `text` spell `name` as something of ours: alone, with one of our plugins, or as our server? */
function spells(text, name, server) {
  const forms = [`(?<![\\w-])${name}(?:-(?:${OWN}))?(?![\\w-])`, `plugin_${name}(?:-core)?(?![a-z0-9-])`, ...(server ? [`mcp__${name}(?![a-z0-9-])`] : [])];
  return new RegExp(forms.join('|'), 'i').test(text);
}

// `*`, `?` and `[x]`; in the pattern of a hook a dot stands for any character too.
const WILD = /\.?[*+?]|\[[^\]]*\]/g;

/**
 * The parts of `name` that a wildcard cuts: a beginning before it (`foun*`, `foundr?`,
 * `emberdoor-c*`) or an ending after it (`*dry-core`). Each as { at, end, piece, start }.
 */
function pieces(text, name) {
  const whole = [name, ...OWN_PLUGINS.map((p) => `${name}-${p}`)];
  return [...text.matchAll(WILD)].flatMap(({ index, 0: sign }) => {
    const before = /[a-z0-9-]+$/i.exec(text.slice(0, index))?.[0] ?? '';
    const from = index + sign.length;
    const after = /^[a-z0-9]+/i.exec(text.slice(from))?.[0] ?? '';
    return [
      ...(before && whole.some((w) => w.startsWith(before.toLowerCase())) ? [{ at: index - before.length, end: index, piece: before, start: true }] : []),
      ...(after && name.endsWith(after.toLowerCase()) ? [{ at: from, end: from + after.length, piece: after, start: false }] : []),
    ];
  });
}

/** `text` with the piece cut out of the present name instead, at every length. */
function repieced(text, { at, end, piece, start }, name, product) {
  const cuts = Array.from(product, (_, i) => (start ? product.slice(0, i + 1) : product.slice(i)));
  return (piece.length > name.length ? [product + piece.slice(name.length)] : cuts).map((p) => text.slice(0, at) + p + text.slice(end));
}

/**
 * Does `text` name something of ours under a former name, whole or cut by a wildcard, with no equal
 * under the present name among `others`? For a rule, the pattern of a hook, a line of an agent file.
 */
export function namesFormer(text, product, others = [], { server = false, cut = true } = {}) {
  const there = new Set(others);
  return formerNames(product).some((n) => (spells(text, n, server) && !there.has(text.replace(new RegExp(n, 'gi'), product)))
    || (cut && pieces(text, n).some((p) => !repieced(text, p, n, product).some((t) => there.has(t)))));
}

/** Rules on something we provide by name. Every other rule is about a path or an address. */
const BY_NAME = /^(?:mcp__|\*|(?:Bash|PowerShell|Skill|Agent|Task)\()/i;
const OTHER_SERVER = /^mcp__(?!plugin_)[^*?[]+?__/i;
const DOT_FOLDER = /\.[a-z]+[*?[]/i;

/** The deny or ask rules that speak of a former name only and got no twin: for a person to translate. */
export function openRules(permissions, kind, product, { server = false } = {}) {
  const list = strings(permissions?.[kind]);
  return list.filter((r) => ruleNamed(product, r, { server }) === r
    && namesFormer(r, product, list, { server, cut: BY_NAME.test(r) ? !OTHER_SERVER.test(r) : DOT_FOLDER.test(r) }));
}

/* ------------------------------------------------------- lists that refuse by name */

const objects = (v) => (Array.isArray(v) ? v.filter(isObj) : []);
/** Each list that refuses a server by its name in .mcp.json: how an entry spells the name, and is made. */
const REJECTS = {
  disabledMcpjsonServers: { names: strings, entry: (name) => name },
  deniedMcpServers: { names: (v) => objects(v).map((e) => e.serverName), entry: (serverName) => ({ serverName }) },
};

/** The lists of a settings file that refuse our server under a former name only. */
export function missingRejections(data, product) {
  return Object.keys(REJECTS).filter((key) => {
    const names = REJECTS[key].names(data?.[key]);
    return formerNames(product).some((n) => names.includes(n)) && !names.includes(product);
  });
}

/** `data` with our present name in each list that refuses a former one. */
export function withRejections(data, product) {
  const added = missingRejections(data, product).map((key) => [key, [...data[key], REJECTS[key].entry(product)]]);
  return added.length ? { ...data, ...Object.fromEntries(added) } : data;
}

/** What refuses something of ours under a former name in another way, for a person to translate: [{ key, text }], a skill with its `name` and `value` too. */
export function openRejections(data, product) {
  const servers = objects(data?.deniedMcpServers).filter((e) => !PRODUCT_NAMES.includes(e.serverName)).map((e) => JSON.stringify(e));
  // The one skill of ours with the product name in its own, as a local install copies it.
  const skills = isObj(data?.skillOverrides) ? data.skillOverrides : {};
  const hidden = formerNames(product).map((n) => `${n}-init`).filter((name) => Object.hasOwn(skills, name) && !Object.hasOwn(skills, `${product}-init`));
  return [
    ...servers.filter((t) => namesFormer(t, product, servers, { server: true, cut: false })).map((text) => ({ key: 'deniedMcpServers', text })),
    ...hidden.map((name) => ({ key: 'skillOverrides', text: JSON.stringify(name), name, value: skills[name] })),
  ];
}
