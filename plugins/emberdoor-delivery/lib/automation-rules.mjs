/**
 * The automations of the platforms that a person switches on, and whether they are (REQ-DELIV-050, -068). Pure. Node standard library only.
 *
 *   preparedRules(tenant, vendor)  -> { rules: [{ id, name, text, trigger, condition, column }], byPerson: [column] }
 *   stateOf(prepared, read, seen, today) -> { state, how: [{ code, ...values }], why }: the messages that say how it was seen, and why it was not
 *
 * `vendor.automation.triggers` (data/platforms.json) says which events the platform has: { id, trigger, condition?, moves }. `moves` picks one of the
 * project's own columns, from `tracker.stateMap` in the order of the file:
 *   work     the first one that means in-progress           review   the second one, when there is one
 *   merged   the first of two or more that mean done        live     the last one that means done
 * So with one such column an item is done when it runs in production, and not when it is merged. The other columns are for a person: no event
 * of a platform says that work is ready, blocked, cancelled, accepted or rejected.
 *
 * `read`  what the platform said of its rules: { status: 'ok', rules: [{ name, enabled, covers }] } | { status, reason } | null, not asked
 * `seen`  `delivery.automationsSeen` of config.json: what a person says they saw work, [{ id, for, by, at }]. `for` is the prepared rule word for
 *         word, so a word about yesterday's rule does not count for today's. It never outweighs a platform that says otherwise.
 */
const COLUMN_FOR = {
  work: ({ working }) => working[0],
  review: ({ working }) => working[1],
  merged: ({ done }) => (done.length > 1 ? done[0] : undefined),
  live: ({ done }) => done.at(-1),
};

export function preparedRules(tenant, vendor) {
  const map = Object.entries(tenant.tracker?.stateMap ?? {});
  const meaning = (state) => map.filter(([, v]) => v === state).map(([column]) => column);
  const columns = { working: meaning('in-progress'), done: meaning('done') };
  const production = tenant.environments.find((e) => e.role === 'production')?.forgeEnvironment;
  const values = { branch: tenant.forge?.defaultBranch ?? 'main', environment: production };
  const rules = (tenant.forge ? vendor.automation?.triggers ?? [] : []).flatMap(({ id, trigger, condition = null, moves }) => {
    const column = COLUMN_FOR[moves](columns);
    const needed = condition?.match(/<(\w+)>/)?.[1];
    if (!column || (needed && !values[needed])) return [];
    const name = `Emberdoor: ${trigger} -> ${column}`;
    const asked = needed ? condition.replace(`<${needed}>`, values[needed]) : condition;
    return [{ id, name, text: asked ? `${name}, when ${asked}` : name, trigger, condition: asked, column }];
  });
  return { rules, byPerson: map.map(([column]) => column).filter((c) => !rules.some((r) => r.column === c)) };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isWord = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 200;
const isDay = (v) => typeof v === 'string' && DAY.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) === v;

/** What a person says of this rule: { by, at }, or why their entry does not count, or null when there is none. */
function wordOn({ id, text }, seen, today) {
  const entries = (Array.isArray(seen) ? seen : []).filter((x) => x?.id === id);
  const good = entries.findLast((x) => x.for === text && isWord(x.by) && isDay(x.at) && x.at <= today);
  if (good) return { by: good.by, at: good.at };
  if (!entries.length) return null;
  return { why: entries.some((x) => x.for === text) ? 'automation-word-incomplete' : 'automation-word-another' };
}

/** `prepared` = { id: of the part of the report, text: the rule or the command, word for word, name: of the rule on the platform, or null }. */
export function stateOf(prepared, read, seen, today) {
  if (read?.status === 'ok') {
    const same = read.rules.filter((r) => r.name === prepared.name);
    const here = same.filter((r) => r.covers);
    if (here.some((r) => r.enabled)) return { state: 'active', how: [{ code: 'rule-seen' }], why: null };
    return { state: 'missing', how: [{ code: here.length ? 'rule-switched-off' : same.length ? 'rule-elsewhere' : 'rule-not-there' }], why: null };
  }
  const word = wordOn(prepared, seen, today);
  if (word?.by) return { state: 'active', how: [{ code: 'automation-seen-by', ...word }], why: null };
  return { state: 'could-not-measure', how: word ? [{ code: word.why }] : [], why: read?.reason ?? null };
}
