/**
 * What a project's settings of the product mean for the gates that protect a run. The rules are those of `gatePolicy` in
 * plugins/emberdoor-core/lib/emberdoor.mjs, which the app cannot import: every folder with settings has a vote, and for
 * each setting the strictest vote wins. One without a `config.json` votes what is built in: everything on.
 *
 *   on         nothing is switched off
 *   some       a gate is off, or only warns, or has an exception that still counts, or lets some tools through
 *   off        the project has switched them off
 *   none       the project has no folder of settings, so no gate is there
 *   not-read   a file is there and says nothing that can be read
 */
const LEVELS = Object.freeze(['off', 'warn', 'gate']);
/** From the one that says least of the danger to the one that says most. */
const WORSE = Object.freeze(['on', 'some', 'not-read', 'none', 'off']);
const isDay = (text) => typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

/** The object in `text`, an empty one when there is no file, or undefined when it cannot be read. */
function objectIn(text) {
  if (text === null) return {};
  try {
    const value = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined;
  } catch { return undefined; }
}
const levelOf = ({ enforcement }) => (LEVELS.includes(enforcement) ? LEVELS.indexOf(enforcement) : LEVELS.length - 1);
const exceptionsIn = ({ overrides }, today) => (Array.isArray(overrides) ? overrides : []).filter((one) => isDay(one?.expires) && one.expires >= today).map(({ gate }) => gate);

/** They take a tool out of the gate of the connectors; the other two classes put it in. */
const EXEMPT = Object.freeze(['read', 'local']);

/**
 * The tools that a project lets through without a check, as the expressions that it has written, and only those that every folder
 * with settings has in the same class. One that the plugin would not take is named too: to say one too many hides nothing.
 */
export function exemptIn(folders) {
  const listed = (name) => folders.map(({ config }) => objectIn(config)?.connectors?.toolClasses?.[name]).map((list) => (Array.isArray(list) ? list.filter((one) => typeof one === 'string' && one !== '') : []));
  return [...new Set(EXEMPT.flatMap((name) => { const [mine = [], ...others] = listed(name); return mine.filter((one) => others.every((list) => list.includes(one))); }))];
}

/** An alternative of the whole pattern: what stands before it is then in none of the names that the other one takes. */
function hasOwnAlternative(pattern) {
  const plain = pattern.replace(/\\./gs, '_').replace(/\[[^\]]*\]/g, '_');
  let depth = 0;
  for (const sign of plain) { if (sign === '(') depth += 1; else if (sign === ')') depth -= 1; else if (sign === '|' && depth <= 0) return true; }
  return false;
}
/** The letters that a pattern begins with and that every name that it takes has. The fewer they are, the more tools it may take. No pattern is run. */
function lettersOf(pattern) {
  if (hasOwnAlternative(pattern)) return 0;
  const [, letters, next] = /^\^?([\w-]*)(.?)/s.exec(pattern);
  return letters.length - (letters !== '' && '?*{'.includes(next) && next !== '' ? 1 : 0);
}
/** One tool, by its whole name. */
export const isOneTool = (pattern) => /^\^mcp__[\w-]+\$$/.test(pattern);
/** First the patterns that begin with the fewest fixed letters, and last the names of one tool. It is a guess at how wide each is, so whoever shows only some says what the others can be. */
export const widestFirst = (patterns) => [
  ...patterns.filter((one) => !isOneTool(one)).map((one) => ({ one, letters: lettersOf(one) })).sort((a, b) => a.letters - b.letters).map(({ one }) => one),
  ...patterns.filter(isOneTool),
];

/** `folders`: `{ config, overrides }` of each folder with settings, as texts, null for a file that is not there. `today` as `2026-01-31`. */
export function gatesFrom(folders, today) {
  if (folders.length === 0) return 'none';
  const [configs, exceptions] = [folders.map(({ config }) => objectIn(config)), folders.map(({ overrides }) => objectIn(overrides))];
  if (configs.includes(undefined) || exceptions.includes(undefined)) return 'not-read';
  const level = LEVELS[Math.max(...configs.map(levelOf))];
  if (level === 'off') return 'off';
  const isOff = (read) => configs.every((one) => read(one) === false);
  const [mine, ...others] = exceptions.map((one) => exceptionsIn(one, today));
  const hasException = mine.some((gate) => others.every((list) => list.includes(gate)));
  return level === 'warn' || hasException || exemptIn(folders).length > 0 || isOff((one) => one.secretScan) || isOff((one) => one.readBeforeWrite) || isOff((one) => one.connectors?.gate) ? 'some' : 'on';
}

export const worstOf = (states) => WORSE[Math.max(...states.map((one) => WORSE.indexOf(one)))];
