/**
 * The delivery file, `delivery.json` in the project's state folder (REQ-DELIV-001, -003, -005). Node
 * standard library only.
 *
 *   tenantFile(root)               where that file is, from the root of the project
 *   readTenant(root, kernel)       { tenant, problems, unreadable }  the file of the working tree
 *   forgeHere(root, kernel)        only `forge` of that file, when nothing is wrong with that part; else null
 *   parseTenant(text, kernel)      the same for a text read elsewhere (lib/tenant-in-git.mjs: in a commit)
 *
 * `tenant` is null whenever there is a problem: nothing works with a file that is wrong in part.
 * A problem is { path, code, values, text }, and none of them ever holds a value of the file that could
 * be a credential. Keys are cleaned, and hidden when they do not look like a name.
 *
 * `readTenant` also reads the two files of the group beside it (lib/group-files.mjs): the rules of tasks.json are given as
 * `taskRules`, and the map of tracker.json is joined with the one of the file (lib/state-map.mjs).
 *
 * The contracts are tenant.v1, tenant.v2 (the first with the lists `reconciliations` and `confirmations`, and with
 * `branches` and `oneEnvironment`) and environment.v1, in the kernel's schemas directory. A file of the first version stays valid. The rules that need
 * two fields are here, because the kernel's validator has no conditionals. So are the values a field may
 * have (data/known-values.json): a new one must not need a new format.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadKnownValues, loadPlatforms } from './data.mjs';
import { say } from './messages.mjs';
import { NEW_STATE_DIR, stateFiles } from './state-folders.mjs';
import { RULES_NAME, TRACKER_NAME, oneOf, rulesFrom, withRules } from './group-files.mjs';
import { joinMaps } from './state-map.mjs';
import { STATES } from './states.mjs';
import { clean } from './text.mjs';

export const TENANT_NAME = 'delivery.json';
/** Where the file of a new project goes. */
export const TENANT_FILE = `${NEW_STATE_DIR}/${TENANT_NAME}`;

/** A project keeps the state folder it has, so the file is looked for in each one it holds. */
export function tenantFile(root) {
  const places = stateFiles(root, TENANT_NAME);
  return path.relative(root, places.find((p) => fs.existsSync(p)) ?? places[0]).split(path.sep).join('/');
}
/** What a tracker's own state may be mapped to. */
export const ITEM_STATES = Object.freeze(['planned', 'ready', 'in-progress', 'blocked', 'cancelled', 'done', 'accepted', 'rejected']);

/**
 * The kinds of test that an environment names, as an adapter has to report them: `functional` for the
 * result of `functional.command` there, `verify` for the one of `commands.verify`, which counts as one test.
 */
export const kindsIn = (environment) => [...(environment?.functional ? ['functional'] : []), ...(environment?.commands?.verify ? ['verify'] : [])];

/** The version of the file that also holds the words of people and the order of the project, and what only it has. */
export const WITH_WORDS = 'tenant.v2';
const ONLY_WITH_WORDS = ['reconciliations', 'confirmations', 'branches', 'oneEnvironment'];

const MAX_BYTES = 256 * 1024;
const MAX_LEVELS = 20;
const HIDDEN = '(hidden)';
/** A container has no tag and no digest: which build goes where is not a matter of this file. */
const CONTAINER = /^[a-z0-9][a-z0-9.-]*(:[0-9]{1,5})?(\/[a-z0-9][a-z0-9._-]*)+$/;

const isTree = (v) => v !== null && typeof v === 'object';

/** Whether the document is nested deeper than the limit; without recursion, which would overflow. */
function tooDeep(data) {
  let level = [data];
  for (let depth = 0; level.length; depth += 1) {
    if (depth > MAX_LEVELS) return true;
    level = level.flatMap((v) => (isTree(v) ? Object.values(v).filter(isTree) : []));
  }
  return false;
}

/** Every string of `value`, keys included, as [path segments, text]. */
function strings(value, at = []) {
  if (typeof value === 'string') return [[at, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, [...at, i]));
  if (isTree(value)) return Object.entries(value).flatMap(([k, v]) => [[at, k], ...strings(v, [...at, k])]);
  return [];
}

const repeated = (list) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

/** Every field whose values the format leaves open, as [path, value, known values]. */
function openValues(t) {
  const known = loadKnownValues();
  const platforms = loadPlatforms();
  const provider = (group, p, at) => at && [p, at.provider, Object.keys(platforms[group])];
  const results = (p, list = []) => list.map((r, i) => [`${p}.${i}.format`, r.format, known.resultFormats]);
  return [
    provider('tracker', 'tracker.provider', t.tracker), provider('forge', 'forge.provider', t.forge), provider('ci', 'ci.provider', t.ci),
    ...(t.chat ?? []).map((c, i) => provider('chat', `chat.${i}.provider`, c)),
    ...t.components.flatMap((c, i) => [
      c.artifact && [`components.${i}.artifact.kind`, c.artifact.kind, known.artifactKinds],
      ...results(`components.${i}.results`, c.results),
    ]),
    ...results('endToEnd.results', t.endToEnd?.results),
    ...t.environments.flatMap((e, i) => [
      e.approval && [`environments.${i}.approval`, e.approval, known.approvals],
      e.rollback && [`environments.${i}.rollback.strategy`, e.rollback.strategy, known.rollbacks],
      ...results(`environments.${i}.functional.results`, e.functional?.results),
    ]),
    ...(t.stateLabels ?? []).map((l, i) => [`stateLabels.${i}.kind`, l.kind, known.labelKinds]),
    t.tasks?.overlap && ['tasks.overlap', t.tasks.overlap, known.overlaps],
  ].filter(Boolean);
}

/** Every place that holds the NAME of a variable, as [path, name]. */
function variableNames(t) {
  const under = (p, o) => Object.entries(o ?? {}).map(([k, v]) => [`${p}.${k}`, v]);
  return [
    ...under('tracker.credentials', t.tracker?.credentials), ...under('forge.credentials', t.forge?.credentials),
    ...t.environments.flatMap((e, i) => (e.credentials ?? []).map((v, j) => [`environments.${i}.credentials.${j}`, v])),
    ...(t.tasks?.throwaway?.databaseUrl ? [['tasks.throwaway.databaseUrl', t.tasks.throwaway.databaseUrl]] : []),
  ];
}
/** A long run of capitals and digits with no underscore is more often a key than the name of one. */
const looksLikeAValue = (name) => name.length > 20 && !name.includes('_');

function environmentRules(t, add) {
  if (repeated(t.environments.map((e) => e.order)).length) add('environments', 'repeated-order');
  const live = t.environments.filter((e) => e.role === 'production').map((e) => e.id);
  if (live.length > 1) add('environments', 'two-productions', { ids: live });
  const both = (t.notUsed ?? []).map((n) => n.role).filter((role) => t.environments.some((e) => e.role === role));
  if (both.length) add('notUsed', 'role-used-and-not-used', { roles: [...new Set(both)] });
  const components = new Set(t.components.map((c) => c.id));
  t.environments.forEach((e, i) => {
    const unknown = (e.components ?? []).filter((id) => !components.has(id));
    if (unknown.length) add(`environments.${i}.components`, 'unknown-component', { ids: unknown });
  });
}

/** What is wrong with what people said about releases that git cannot judge (lib/confirmations.mjs). */
function confirmationRules(list, add) {
  if (repeated(list.map((c) => `${c.task} ${c.release.id}`)).length) add('confirmations', 'confirmation-twice');
  list.forEach(({ task, meaning, replacedBy }, i) => {
    if ((meaning === 'replaced') !== Boolean(replacedBy)) add(`confirmations.${i}`, 'replaced-by-with-replaced');
    else if (replacedBy === task) add(`confirmations.${i}`, 'replaced-by-itself');
  });
}

/** The order that the project chose (lib/order.mjs). The main branch only moves to what was tried, so nothing is merged into it. */
function orderRules(t, add) {
  const { development, mergeInto } = t.branches ?? {};
  const main = t.forge?.defaultBranch;
  if (development && development === main) add('branches.development', 'development-is-default');
  else if (development && main && mergeInto?.includes(main)) add('branches.mergeInto', 'merge-into-default', { branch: clean(main) });
  else if (development && mergeInto && !mergeInto.includes(development)) add('branches.mergeInto', 'development-not-listed', { branch: clean(development) });
  if (t.oneEnvironment && !(t.environments.length === 1 && t.environments[0].role === 'production')) add('oneEnvironment', 'one-environment');
}

/** Only for the second version: a file of the first one that was valid stays valid. */
function labelRules(t, add) {
  if (t.schema !== WITH_WORDS) return;
  (t.stateLabels ?? []).forEach((l, i) => {
    if (Object.hasOwn(STATES, l.kind) && !STATES[l.kind].includes(l.state)) add(`stateLabels.${i}.state`, 'label-of-no-state', { kind: l.kind, known: STATES[l.kind] });
  });
}

/** The rules between fields. Runs only on a document the schema accepted. */
function crossRules(t) {
  const out = [];
  const add = (p, code, values) => out.push({ path: p, ...say(code, values) });
  for (const [list, name] of [[t.components, 'components'], [t.environments, 'environments']]) {
    const ids = repeated(list.map((x) => x.id));
    if (ids.length) add(name, 'repeated-id', { ids });
  }
  environmentRules(t, add);
  orderRules(t, add);
  for (const [p, value, known] of openValues(t)) if (!known.includes(value)) add(p, 'unknown-value', { known });
  for (const [p, name] of variableNames(t)) if (looksLikeAValue(name)) add(p, 'not-a-variable-name');
  if (Object.values(t.tracker?.stateMap ?? {}).some((v) => !ITEM_STATES.includes(v))) add('tracker.stateMap', 'unknown-value', { known: ITEM_STATES });
  if (repeated((t.stateLabels ?? []).map((l) => `${l.kind} ${l.state}`)).length) add('stateLabels', 'repeated-label');
  const e2e = t.endToEnd;
  if (e2e?.skip === true && !e2e.reason) add('endToEnd', 'skip-needs-reason');
  if (e2e?.skip === true && e2e.command) add('endToEnd', 'command-and-skip');
  if (e2e && e2e.skip !== true && !(e2e.command && e2e.results)) add('endToEnd', 'command-and-results');
  t.components.forEach((c, i) => {
    if (c.stack === 'custom' && !c.verify) add(`components.${i}`, 'custom-needs-verify');
    if (c.artifact?.kind === 'container' && !CONTAINER.test(c.artifact.name)) add(`components.${i}.artifact.name`, 'container-name');
  });
  confirmationRules(t.confirmations ?? [], add);
  labelRules(t, add);
  return out;
}

/** The validator's sentences about one value, each with the code and the values it becomes. */
const WRONG = [
  [/^must be one of (\[.*\])$/, (m) => ['not-in-list', { known: JSON.parse(m[1]) }]],
  [/^must equal "([^"]*)"$/, (m) => ['not-in-list', { known: [m[1]] }]],
  [/^expected (\S+), got (\S+)$/, (m) => ['wrong-type', { expected: m[1], found: m[2] }]],
  [/^longer than (\d+) characters$/, (m) => ['too-long', { limit: Number(m[1]) }]],
  [/^shorter than (\d+) characters$/, (m) => ['too-short', { limit: Number(m[1]) }]],
  [/^(?:does not match|is not a valid) (.+)$/, (m) => ['wrong-form', { form: m[1] }]],
  [/^below minimum (\S+)$/, (m) => ['too-low', { limit: Number(m[1]) }]],
  [/^above maximum (\S+)$/, (m) => ['too-high', { limit: Number(m[1]) }]],
  [/^needs at least (\d+) items$/, (m) => ['too-few', { limit: Number(m[1]) }]],
  [/^allows at most (\d+) items$/, (m) => ['too-many', { limit: Number(m[1]) }]],
];
function wrongValue(message) {
  for (const [form, make] of WRONG) {
    const m = form.exec(message);
    if (m) return say(...make(m));
  }
  return say('wrong-value', { detail: clean(message, 300) });
}

/** What the kernel's validator found, as problems. Its messages quote the names of keys and no value. */
function schemaProblems(data, kernel, { at, nameOf }) {
  const loaded = kernel.loadSchema(data?.schema === WITH_WORDS ? WITH_WORDS : 'tenant.v1');
  return kernel.validate(loaded.schema, data, { schemaDir: loaded.dir }).map((e) => {
    const [, pointer, message] = /^#((?:\/[\s\S]*?)?): ([\s\S]*)$/.exec(e) ?? [null, '', e];
    const where = at(pointer.split('/').filter(Boolean));
    const unknown = /^unexpected property "([\s\S]*)"$/.exec(message);
    if (unknown && !pointer && ONLY_WITH_WORDS.includes(unknown[1])) return { path: where, ...say('needs-second-version', { key: unknown[1], schema: WITH_WORDS }) };
    if (unknown) return { path: where, ...say('unknown-key', { key: nameOf(unknown[1]) }) };
    const missing = /^missing required property "([\s\S]*)"$/.exec(message);
    if (missing) return { path: where, ...say('missing-key', { key: missing[1] }) };
    return { path: where, ...wrongValue(message) };
  });
}

/** Parse and check one delivery file. The parser's own message is never used: it echoes its input. */
export function parseTenant(text, kernel, file = TENANT_FILE) {
  const refuse = (problems) => ({ tenant: null, problems, unreadable: false });
  let data;
  try { data = JSON.parse(String(text).replace(/^\ufeff/, '')); } catch {
    return refuse([{ path: '', ...say('not-json', { file }) }]);
  }
  if (tooDeep(data)) return refuse([{ path: '', ...say('too-deep', { levels: MAX_LEVELS }) }]);

  /** A key as it may be shown: only when it looks like the name of one. */
  const nameOf = (s) => (/^[A-Za-z][A-Za-z_-]{0,40}$/.test(s) && !kernel.findSecret(s) ? s : null);
  const at = (segments) => segments.map((s) => (/^\d+$/.test(s) ? String(s) : nameOf(String(s)) ?? HIDDEN)).join('.');

  const secrets = strings(data).filter(([, s]) => kernel.findSecret(s)).map(([p]) => ({ path: at(p), ...say('looks-like-a-credential') }));
  const problems = [...secrets, ...schemaProblems(data, kernel, { at, nameOf })];
  if (!problems.length) problems.push(...crossRules(data));
  return problems.length ? refuse(problems) : { tenant: data, problems: [], unreadable: false };
}

/** The text of the file, or why there is none, as [code, values]. */
function textOf(root, file, kernel) {
  const at = path.join(root, ...file.split('/'));
  try {
    kernel.checkWritable(root, at);
    const text = kernel.readInside(root, at);
    if (text === null) return { why: fs.existsSync(at) ? ['file-refused', { file }] : ['file-missing', { file }] };
    return Buffer.byteLength(text) > MAX_BYTES ? { why: ['file-too-large', { file, bytes: MAX_BYTES }] } : { text };
  } catch (err) {
    return { why: err.code === kernel.REFUSED ? ['file-refused', { file }] : ['file-unreadable', { file, error: err.code ?? 'unknown error' }] };
  }
}

/** Which repository this clone is about can be said also while another part of the file is wrong. */
export function forgeHere(root, kernel) {
  const { text } = textOf(root, tenantFile(root), kernel);
  if (text === undefined) return null;
  const { tenant, problems } = parseTenant(text, kernel);
  if (tenant) return tenant.forge ?? null;
  // The first two kinds are about the whole file. A problem in `forge` itself has a path that begins so.
  if (problems.some((p) => ['not-json', 'too-deep'].includes(p.code) || /^forge(\.|$)/.test(p.path))) return null;
  return JSON.parse(text.replace(/^\ufeff/, ''))?.forge ?? null;
}

/** The delivery file with the two maps joined: { tenant }, or { differ: [state] }, or { unreadable: true }. */
export function withMap(tenant, trackerFile) {
  if (!tenant.tracker) return { tenant };
  const { stateMap, differ, unreadable } = joinMaps(trackerFile, tenant.tracker.stateMap);
  if (unreadable) return { unreadable };
  if (differ.length) return { differ: differ.map((state) => clean(state, 100)) };
  return { tenant: trackerFile.state === 'absent' ? tenant : { ...tenant, tracker: { ...tenant.tracker, stateMap } } };
}

/** A file of the group in the working tree, in whichever state folder. */
function besideHere(root, name, kernel) {
  const there = stateFiles(root, name).filter((p) => fs.lstatSync(p, { throwIfNoEntry: false }));
  return oneOf(there.map((p) => textOf(root, path.relative(root, p).split(path.sep).join('/'), kernel).text ?? null));
}

/** What the group says beside the delivery file, added to one that was read. */
function withGroup(read, root, kernel) {
  if (!read.tenant) return read;
  const { tenant, differ, unreadable } = withMap(read.tenant, besideHere(root, TRACKER_NAME, kernel));
  if (tenant) return { ...read, tenant: withRules(tenant, rulesFrom(besideHere(root, RULES_NAME, kernel), kernel)) };
  const problem = unreadable ? { path: '', ...say('tracker-file-unreadable', { file: TRACKER_NAME }) } : { path: 'tracker.stateMap', ...say('state-maps-differ', { file: TRACKER_NAME, states: differ }) };
  return { tenant: null, problems: [problem], unreadable: Boolean(unreadable) };
}

export function readTenant(root, kernel) {
  const file = tenantFile(root);
  const { text, why } = textOf(root, file, kernel);
  if (text !== undefined) return withGroup(parseTenant(text, kernel, file), root, kernel);
  return { tenant: null, unreadable: true, problems: [{ path: '', ...say(...why) }] };
}
