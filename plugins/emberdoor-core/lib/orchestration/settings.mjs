/**
 * The `orchestration` settings (ROADMAP M101, decisions D68 and D69). Pure, no imports: the kernel
 * reads its defaults and its rule from here, and lib/strictest.mjs its merge.
 *
 *   overlap          what happens when a subagent is sent out to write files that a running one was
 *                    also given: `refuse` (the default), `warn` or `off`
 *   silentMinutes    a subagent that has written nothing for this long may be over or not: whoever wants
 *                    its files is asked about, it is not refused and not let through
 *   checkpointAt     the share of its turn limit at which a subagent is told to write down what it has
 *   contextPressure  `at`: the share of the context window that counts as pressure. `checkpoint`:
 *                    `required` (the default) refuses the next dispatch until a handoff was written
 *                    under pressure, `advised` only says so, `off` says nothing
 */
export const ORCHESTRATION_DEFAULTS = Object.freeze({
  overlap: 'refuse',
  silentMinutes: 30,
  checkpointAt: 0.7,
  contextPressure: Object.freeze({ at: 0.8, checkpoint: 'required' }),
});
export const OVERLAP = Object.freeze(['off', 'warn', 'refuse']);
export const CHECKPOINT = Object.freeze(['off', 'advised', 'required']);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const share = (v) => typeof v === 'number' && v >= 0.1 && v <= 0.95;
const each = (v, known) => isObject(v) && Object.entries(v).every(([k, x]) => Object.hasOwn(known, k) && known[k](x));

export const ORCHESTRATION_RULE = Object.freeze({
  check: (v) => each(v, {
    overlap: (x) => OVERLAP.includes(x), silentMinutes: (x) => Number.isInteger(x) && x >= 1 && x <= 1440, checkpointAt: share,
    contextPressure: (x) => each(x, { at: share, checkpoint: (c) => CHECKPOINT.includes(c) }),
  }),
  expected: 'an object { "overlap": "refuse"|"warn"|"off", "silentMinutes": 30, "checkpointAt": 0.7, "contextPressure": { "at": 0.8, "checkpoint": "required"|"advised"|"off" } } (shares from 0.1 to 0.95, minutes from 1 to 1440)',
});

/** The settings in force: what a configuration leaves out keeps its default. */
export function orchestrationSettings(cfg) {
  const own = cfg?.orchestration ?? {};
  return { ...ORCHESTRATION_DEFAULTS, ...own, contextPressure: { ...ORCHESTRATION_DEFAULTS.contextPressure, ...own.contextPressure } };
}

const last = (order, values) => values.reduce((a, b) => (order.indexOf(a) >= order.indexOf(b) ? a : b));

/** Several projects that govern one place: the strictest vote of each setting. */
export function strictestOrchestration(cfgs) {
  const votes = cfgs.map(orchestrationSettings);
  return {
    overlap: last(OVERLAP, votes.map((v) => v.overlap)),
    silentMinutes: Math.max(...votes.map((v) => v.silentMinutes)),
    checkpointAt: Math.min(...votes.map((v) => v.checkpointAt)),
    contextPressure: {
      at: Math.min(...votes.map((v) => v.contextPressure.at)),
      checkpoint: last(CHECKPOINT, votes.map((v) => v.contextPressure.checkpoint)),
    },
  };
}
