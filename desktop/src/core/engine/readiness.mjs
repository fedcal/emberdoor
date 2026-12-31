/**
 * Whether the engine is ready, out of what this computer answered: six rows in their order, the one thing to do, and what
 * is only named. No answer is ever made into a good one, and what nobody asked is not "missing".
 *
 * `facts`, made by src/computer/engine/check.mjs:
 *   at, inProject     when it was asked, and whether for the open project or for no project
 *   claude            { state: 'found' | 'absent' | 'unknown', reason, version, canAsk }
 *   signedIn          { state: 'yes' | 'no' | 'not-known', reason }
 *   list              { state: 'read' | 'unknown', reason, plugins, unreadable }, the plugins as in core/plugin-list.mjs
 */
import { FIRST_GOOD, isNewEnough } from '../emberdoor-version.mjs';
import { FORMER, PRODUCT } from '../identity.mjs';
import { compareVersions, isVersion } from '../update/version.mjs';

/**
 * The first version of Claude Code that says which run of a worker an event is of (`run_id`, ADR-0014). Null: nobody has
 * found it. The documentation gives it for the Agent SDK only, and the trial X2 settles it for the program. Until then no
 * version is called good enough, and only what is below the last floor of the protections is too old.
 */
export const FIRST_WITH_RUNS = null;

/**
 * The first version with `claude auth status` (changelog, read on 25 December 2026). An older one may take words that it
 * does not know for a request, and `claude "query"` starts a session: it is asked for its version and nothing else.
 */
export const ANSWERS_SIGN_IN = '2.1.41';

/** What does not hold below a version, or is not proven there: `data/runtime-support.json` of the plugin, which a test compares. */
export const PROTECTIONS = Object.freeze([
  Object.freeze({ id: 'gate-failure-deny', floor: '2.1.295', below: 'inactive' }),
  Object.freeze({ id: 'skill-shell-command', floor: '2.1.332', below: 'inactive' }),
  Object.freeze({ id: 'headless-ask', floor: '2.1.337', below: 'not-known' }),
]);

export const CHECKS = Object.freeze(['program', 'version', 'signIn', 'core', 'departments', 'others']);
const WRONG = ['missing', 'too-old'];
const KERNELS = [PRODUCT.plugin, FORMER.plugin];

const isBefore = (version, floor) => isVersion(version) && compareVersions(version, floor) < 0;
/** A version that cannot be compared is not one that may be asked. */
export const mayAskSignIn = (version) => isVersion(version) && compareVersions(version, ANSWERS_SIGN_IN) >= 0;
const row = (state, why, values = {}) => ({ state, why, values });
const LATER = row('later', 'later');

function programRow({ state, canAsk }) {
  if (state === 'absent') return row('missing', 'absent');
  if (state !== 'found') return row('not-known', 'no-answer');
  return canAsk ? row('ok', 'found') : row('not-known', 'cannot-ask');
}

/** Too old is what is below either floor: that of the protections, or the first version that can do the work. Good needs both known. */
function versionRow({ state, version }, first) {
  if (state !== 'found') return LATER;
  if (!isVersion(version)) return row('not-known', 'odd', { version: version ?? '' });
  const last = PROTECTIONS.at(-1).floor;
  const needed = first !== null && isBefore(last, first) ? first : last;
  if (isBefore(version, needed)) return row('too-old', 'too-old', { version, needed });
  return first === null ? row('not-known', 'unproven', { version }) : row('ok', 'enough', { version, needed });
}

function signInRow({ state, reason }) {
  if (reason === 'not-asked') return LATER;
  return { yes: row('ok', 'yes'), no: row('missing', 'no') }[state] ?? row('not-known', 'no-answer');
}

/** The plugin that has the gates: the one that is on, or else the first of ours. */
const coreOf = (plugins) => {
  const mine = plugins.filter(({ ours, name }) => ours && KERNELS.includes(name));
  return mine.find(({ state }) => state === 'on') ?? mine[0] ?? null;
};

function coreRow({ state, plugins, unreadable }) {
  if (state !== 'read') return row('not-known', 'no-list');
  const core = coreOf(plugins);
  if (!core) return unreadable > 0 ? row('not-known', 'unreadable') : row('missing', 'none');
  if (core.state === 'elsewhere') return row('missing', 'elsewhere');
  if (core.state === 'off') return row('missing', 'off');
  if (core.state !== 'on') return row('not-known', 'not-said');
  // The agents are started without what a project brings (computer/engine/claude/options.mjs), so this one would not be there.
  if (core.onlyHere) return row('missing', 'one-project');
  return core.broken ? row('not-known', 'broken') : row('ok', 'on');
}

/** Claude Code writes the commit after the three numbers of a plugin that it follows. */
const numbersOf = (version) => /^(\d{1,6}\.\d{1,6}\.\d{1,6})(?:-[0-9a-f]{4,40})?$/.exec(version ?? '')?.[1] ?? null;

/** What is not known about ours: one that may be on, one that is on and did not load well, or a row that could be one of them. */
function doubtAbout(ours, unreadable) {
  if (ours.some(({ state }) => state === 'unknown')) return 'not-said';
  if (ours.some(({ state, broken }) => state === 'on' && broken)) return 'broken';
  return unreadable > 0 ? 'unreadable' : null;
}

/** What is known to be wrong comes before what is not known. */
function departmentsRow({ state, plugins, unreadable }) {
  if (state !== 'read') return row('not-known', 'no-list');
  const core = coreOf(plugins);
  const ours = plugins.filter((plugin) => plugin.ours);
  const used = ours.filter((plugin) => plugin === core || plugin.state === 'on');
  const versions = used.map(({ version }) => numbersOf(version));
  const known = versions.filter(Boolean).toSorted(compareVersions);
  const values = { version: known[0], last: known.at(-1), needed: FIRST_GOOD };
  if (known.some((version) => !isNewEnough(version))) return row('too-old', 'too-old', values);
  const narrow = ours.filter((plugin) => plugin !== core && plugin.onlyHere);
  if (narrow.length > 0) return row('missing', 'one-project', { names: narrow.map(({ name }) => name).join(', ') });
  const doubt = doubtAbout(ours, unreadable);
  if (doubt) return row('not-known', doubt);
  if (used.length === 0) return LATER;
  if (known.length < versions.length) return row('not-known', 'not-written');
  return row('ok', known[0] === known.at(-1) ? 'same' : 'different', values);
}

/** Nothing is judged here, and nothing is guessed: one that may be on is counted apart, and with a row that cannot be read no count is whole. */
function othersRow({ state, plugins, unreadable }) {
  if (state !== 'read') return row('not-known', 'no-list');
  const others = plugins.filter(({ ours }) => !ours);
  if (unreadable > 0) return row('not-known', 'unreadable', { count: others.length });
  if (others.length === 0) return row('seen', 'none');
  const [on, unsaid] = ['on', 'unknown'].map((which) => others.filter((plugin) => plugin.state === which).length);
  const off = others.length - on - unsaid;
  return unsaid > 0 ? row('seen', 'some-unsaid', { on, off, unsaid }) : row('seen', 'count', { on, off });
}

/** What puts a row right that is wrong, by its reason or by its name. */
const REMEDY = { absent: 'install', version: 'update', signIn: 'sign-in', none: 'add', elsewhere: 'add', off: 'turn-on', 'one-project': 'for-person', departments: 'renew' };
/** Not wrong for certain, and an update is what helps. */
const UPDATED = ['cannot-ask', 'odd'];
/** What the page of the plugins explains better than another look. */
const EXPLAINED = ['not-said', 'broken', 'unreadable', 'not-written'];

/** The one thing to do. */
function firstThing(rows) {
  const wrong = rows.find(({ state, why }) => WRONG.includes(state) || UPDATED.includes(why));
  if (wrong) return UPDATED.includes(wrong.why) ? 'update' : REMEDY[wrong.why] ?? REMEDY[wrong.id];
  const unknown = rows.find(({ state, why }) => state === 'not-known' && why !== 'unproven');
  if (!unknown) return 'go-on';
  return EXPLAINED.includes(unknown.why) ? 'look-at-plugins' : 'check-again';
}

const kindOf = ({ state, reason }) => (state !== 'unknown' ? 'checked' : reason === 'timeout' ? 'silent' : 'stopped');

/**
 * `rows` are `{ id, state, why, values }`, with `state` one of ok, missing, too-old, not-known, seen (nothing to judge) and
 * later (asked once what comes before is there). `todo` is the one thing to do, `then` the rows that are wrong after it, `proven` whether
 * everything is known to be good. `kind` is 'silent' or 'stopped' when Claude Code gave not even its version.
 */
export function readinessOf(facts, { firstWithRuns = FIRST_WITH_RUNS } = {}) {
  const { claude, signedIn, list } = facts;
  const unprotected = PROTECTIONS.filter(({ floor }) => isBefore(claude.version, floor));
  const asked = claude.state === 'found' && list.reason !== 'not-asked';
  const ofList = (make) => (asked ? make(list) : LATER);
  const made = [programRow(claude), versionRow(claude, firstWithRuns), signInRow(signedIn), ofList(coreRow), ofList(departmentsRow), ofList(othersRow)];
  const rows = CHECKS.map((id, i) => ({ id, ...made[i] }));
  const wrong = rows.filter(({ state }) => WRONG.includes(state));
  return {
    kind: kindOf(claude), rows, unprotected, todo: firstThing(rows), then: wrong.slice(1).map(({ id }) => id),
    proven: rows.every(({ state }) => state === 'ok' || state === 'seen'),
  };
}

/** Of several states the one that counts for all of them, as a piece of the port. */
const pieceOf = (states) => ['missing', 'too-old', 'not-known'].find((state) => states.includes(state)) ?? (states.every((state) => state === 'ok') ? 'ok' : 'not-known');

/** The same as the answer of `check` in interface 3: `{ program, signedIn, plugins, version }`. */
export function piecesOf(facts, options) {
  const states = Object.fromEntries(readinessOf(facts, options).rows.map(({ id, state }) => [id, state]));
  return {
    program: pieceOf([states.program, states.version]), signedIn: pieceOf([states.signIn]),
    plugins: pieceOf([states.core, states.departments]), version: facts.claude.version,
  };
}
