/**
 * The `disciplines` setting (ROADMAP M93, D63, D64): which working habits Emberdoor warns about while the agent writes, from
 * which size, and whether a request gets a hint. They advise and never block, so `gate` is refused and says why. The order of tests has a setting of its
 * own, `tdd.level`: one habit, one key. A leaf module, so lib/emberdoor.mjs can use it.
 */
export const LEVELS = Object.freeze(['off', 'warn']);
/** `smallChange`: up to this many source files and lines a change needs no design at `solo`. Data, because the right value is open (Q35). */
export const DISCIPLINES = Object.freeze({ design: 'warn', debug: 'warn', routing: 'off', failedFixes: 3, fixRounds: 5, escalateRound: 3, smallChange: Object.freeze({ files: 2, lines: 60 }) });

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isLevel = (v) => LEVELS.includes(v);
const isCount = (v) => Number.isInteger(v) && v >= 1 && v <= 1000;
const isSize = (v) => Number.isInteger(v) && v >= 0 && v <= 100000;
const each = (v, known) => isObject(v) && Object.entries(v).every(([k, x]) => Object.hasOwn(known, k) && known[k](x));

export const DISCIPLINES_RULE = Object.freeze({
  check: (v) => each(v, { design: isLevel, debug: isLevel, routing: (x) => x === 'on' || x === 'off', failedFixes: isCount, fixRounds: isCount, escalateRound: isCount, smallChange: (s) => each(s, { files: isSize, lines: isSize }) }),
  expected: 'an object { "design": "off"|"warn", "debug": "off"|"warn", "routing": "on"|"off", "failedFixes", "fixRounds", "escalateRound": 1 to 1000, "smallChange": { "files": n, "lines": n } } ("gate" is not accepted: a discipline advises, it never blocks; the order of tests is set by `tdd.level`)',
});

/** The setting with each value it does not name filled in. */
export const withDefaults = (v) => ({ ...DISCIPLINES, ...v, smallChange: { ...DISCIPLINES.smallChange, ...v?.smallChange } });

/** The strictest vote of each value: on where any is on, and the lower number. A hint is only context, so there `off` wins. */
export function strictestDisciplines(cfgs) {
  const votes = cfgs.map((c) => withDefaults(c.disciplines));
  const level = (k) => (votes.some((v) => v[k] !== 'off') ? 'warn' : 'off');
  const least = (get) => Math.min(...votes.map(get));
  return { design: level('design'), debug: level('debug'), routing: votes.some((v) => v.routing === 'off') ? 'off' : 'on', failedFixes: least((v) => v.failedFixes), fixRounds: least((v) => v.fixRounds), escalateRound: least((v) => v.escalateRound), smallChange: { files: least((v) => v.smallChange.files), lines: least((v) => v.smallChange.lines) } };
}
