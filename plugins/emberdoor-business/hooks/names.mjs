/**
 * The names this product has had, in one place.
 *
 * A project keeps text written while the product had another name: permission rules, connector
 * classes, token budgets, hook entries of a local install. Everything that has to understand such
 * text asks this file, so the code reads the same before and after a rename. The renaming script
 * must leave this file alone.
 *
 * An alias may only ever TIGHTEN: it makes a deny, an ask, a stricter class or a lower limit apply
 * under the present name too. It never carries an allow rule, an exemption or an approval over; only
 * a person who runs `migrate --apply` copies an allow rule, one for one (lib/allow-rules.mjs).
 *
 * This file is VENDORED: foundry-business ships a byte-identical copy as `hooks/names.mjs`, for the
 * reason given in outward-tools.mjs. `test/names.test.mjs` fails when the copies differ.
 * No imports, and every function is pure.
 */

/** Every name of the product, oldest first. Lower case, letters only. */
export const PRODUCT_NAMES = Object.freeze(['foundry', 'emberdoor']);

/**
 * The project state folder under every name, oldest first. Each of them is protected for good: by
 * the configuration gate, the file rules, the ignore rules and the safe writes. A rule that has to
 * recognise the folder reads its names from here and spells none itself.
 */
export const STATE_DIRS = Object.freeze(PRODUCT_NAMES.map((n) => `.${n}`));

/** The marketplace id this release is published under. */
export const MARKETPLACE_ID = 'emberdoor';

const ANY = PRODUCT_NAMES.join('|');
const PLUGIN = new RegExp(`^(?:${ANY})(?:-([a-z0-9]+(?:-[a-z0-9]+)*))?$`);
const PLUGIN_TOOL = new RegExp(`^mcp__plugin_(${ANY})-core_\\1__(.+)$`, 's');
const PROJECT_TOOL = new RegExp(`^mcp__(${ANY})__(.+)$`, 's');
// Not after `.`, `/` or `@`: the state folder, a path and the marketplace id keep their name.
const STANDS_ALONE = new RegExp(`(?<![A-Za-z0-9.@/\\\\-])(?:${ANY})(?![A-Za-z0-9])`, 'g');
const MEMORY = new RegExp(`^(${ANY})-([a-z0-9]+)-(.+)$`);

const others = (name) => PRODUCT_NAMES.filter((n) => n !== name);

/** The part after the product name (`foundry-dev` gives `dev`, the bare name gives ``), else null. */
export function ownPlugin(name) {
  const m = PLUGIN.exec(String(name));
  return m ? m[1] ?? '' : null;
}

/** An `enabledPlugins` key of ours, plugin and marketplace under any of the names. */
export function isOwnPluginKey(key) {
  const [plugin, marketplace, ...rest] = String(key).split('@');
  return rest.length === 0 && PRODUCT_NAMES.includes(marketplace) && ownPlugin(plugin) !== null;
}

/** `<product>-<short>`, or the product alone for an empty short name. */
export function pluginNamed(product, short) {
  return short ? `${product}-${short}` : product;
}

/** The same plugin under each of the other names. */
export function pluginAliases(name) {
  const short = ownPlugin(name);
  return short === null ? [] : PRODUCT_NAMES.map((n) => pluginNamed(n, short)).filter((n) => n !== name);
}

/**
 * The same MCP tool of ours under each of the other names, in the same form: as the plugin's server
 * (`mcp__plugin_<name>-core_<name>__x`) or as a server the project declares (`mcp__<name>__x`).
 * Empty for any other tool.
 */
export function toolAliases(tool) {
  const plugin = PLUGIN_TOOL.exec(String(tool));
  if (plugin) return others(plugin[1]).map((n) => `mcp__plugin_${n}-core_${n}__${plugin[2]}`);
  const project = PROJECT_TOOL.exec(String(tool));
  return project ? others(project[1]).map((n) => `mcp__${n}__${project[2]}`) : [];
}

/** True when `text` spells the product name that `alias` uses. */
export function mentionsNameOf(text, alias) {
  const lower = String(text).toLowerCase();
  return PRODUCT_NAMES.some((n) => alias.includes(n) && lower.includes(n));
}

/** Every name an environment variable of ours has had, newest first: `envNames('PROJECT_DIR')`. */
export const envNames = (part) => [...PRODUCT_NAMES].reverse().map((n) => `${n.toUpperCase()}_${part}`);

/** The value of such a variable under the newest name that is set, else undefined. */
export const envValue = (env, part) => envNames(part).map((n) => env[n]).find(Boolean);

/**
 * The settings a profile writes into config.json, `<product>Config` under any of the names. With
 * more than one, the newest name decides each setting it holds. guardConfig() still withholds
 * whatever would loosen the project, whichever name it came under.
 */
export function profileConfig(profile) {
  const found = PRODUCT_NAMES.map((n) => profile?.[`${n}Config`]).filter(Boolean);
  return found.length ? Object.assign({}, ...found) : null;
}

/** An identifier with every product name in it written as `product`. */
export function idNamed(product, id) {
  return String(id).replace(STANDS_ALONE, product);
}

/** The same identifier (a workflow, wave, agent or skill) under each of the other names. */
export function idAliases(id) {
  const text = String(id);
  return [...new Set(PRODUCT_NAMES.map((n) => idNamed(n, text)))].filter((x) => x !== text);
}

/**
 * The folder of an agent's memory, `<plugin>-<agent>`, under `product`; null when it is not ours.
 * The agent's own name may start with the product name too.
 */
export function memoryFolderNamed(product, folder) {
  const m = MEMORY.exec(String(folder));
  return m ? `${product}-${m[2]}-${m[3].replace(new RegExp(`^(?:${ANY})(?=-|$)`), product)}` : null;
}

/**
 * A permission rule with our own names in it written as `product`; the rule itself when there is
 * nothing to change. Covers MCP tools of ours, `Skill(...)`, `Agent(...)`, `Task(...)` and a shell
 * command that starts with our command's name; a path rule is never changed.
 */
export function ruleNamed(product, rule) {
  const text = String(rule);
  if (/^mcp__/.test(text)) {
    return text
      .replace(new RegExp(`^mcp__plugin_(${ANY})(?![A-Za-z0-9])(-core)?(?:(_)\\1(?![A-Za-z0-9]))?`), (all, n, core = '', sep) => `mcp__plugin_${product}${core}${sep ? `_${product}` : ''}`)
      .replace(new RegExp(`^mcp__(?:${ANY})(?![A-Za-z0-9])`), `mcp__${product}`);
  }
  if (/^(?:Bash|PowerShell)\(/.test(text)) return text.replace(new RegExp(`\\((?:${ANY})(?![\\w-])`), `(${product}`);
  const named = /^((?:Skill|Agent|Task)\()(.*)$/s.exec(text);
  return named ? named[1] + idNamed(product, named[2]) : text;
}
