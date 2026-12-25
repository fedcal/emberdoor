/**
 * The tenant file, `.emberdoor/delivery.json` (REQ-DELIV-001, -003, -005). Node standard library only.
 *
 *   readTenant(root, kernel)       { tenant, problems, unreadable }  the file of the working tree
 *   parseTenant(text, kernel)      the same for a text read elsewhere (the default branch)
 *   kindsIn(environment)           the kinds of test that have to pass there
 *
 * `tenant` is null whenever there is a problem: nothing works with a file that is wrong in part.
 * A problem has a dotted `path` and a `message`, and neither ever holds a value of the file: a value
 * in the wrong place may be a credential. Keys are cleaned, and hidden when they look like one.
 *
 * The contract is tenant.v1 or tenant.v2, as the file says, and environment.v1 in the kernel's schemas directory. The rules that
 * need two fields are here, because the kernel's validator has no conditionals.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadPlatforms } from './data.mjs';
import { STATES } from './states.mjs';
import { clean } from './text.mjs';

export const TENANT_FILE = '.emberdoor/delivery.json';
/** The version of the contract that also has what people say: `reconciliations` and `confirmations`. */
export const WITH_WORDS = 'tenant.v2';
const needsWords = (key, pointer) => !pointer && ['reconciliations', 'confirmations'].includes(key);
/** What a tracker's own state may be mapped to. */
export const ITEM_STATES = Object.freeze(['planned', 'ready', 'in-progress', 'blocked', 'cancelled', 'done', 'accepted', 'rejected']);

/**
 * The kinds of test that an environment names, as an adapter has to report them: `functional` for the
 * result of `functional.command` there, `verify` for the one of `commands.verify`, which counts as one test.
 */
export const kindsIn = (environment) => [...(environment?.functional ? ['functional'] : []), ...(environment?.commands?.verify ? ['verify'] : [])];

const MAX_BYTES = 256 * 1024;
const HIDDEN = '(hidden: it looks like a credential)';

/** Every string of `value`, keys included, as [path segments, text]. */
function strings(value, at = []) {
  if (typeof value === 'string') return [[at, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, [...at, i]));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => [[at, k], ...strings(v, [...at, k])]);
  }
  return [];
}

const repeated = (list) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

/** What is wrong with what people said about releases that git cannot judge (lib/confirmations.mjs). */
function confirmationProblems(list) {
  const twice = repeated(list.map((c) => `${c.task} ${c.release.id}`)).length > 0;
  const wrongIn = ({ task, meaning, replacedBy }) => {
    if ((meaning === 'replaced') !== Boolean(replacedBy)) return 'the meaning replaced needs replacedBy, the task that replaced it, and no other meaning has it';
    return replacedBy === task ? 'a task is not replaced by itself' : null;
  };
  return [
    ...(twice ? [{ path: 'confirmations', message: 'more than one for the same task and release: keep the one that is meant' }] : []),
    ...list.flatMap((c, i) => (wrongIn(c) ? [{ path: `confirmations.${i}`, message: wrongIn(c) }] : [])),
  ];
}

/** The rules between fields. Runs only on a document the schema accepted. */
function crossRules(t) {
  const out = [];
  const add = (p, message) => out.push({ path: p, message });
  for (const [list, name] of [[t.components, 'components'], [t.environments, 'environments']]) {
    const dup = repeated(list.map((x) => x.id));
    if (dup.length) add(name, `the id ${dup.join(', ')} is used more than once`);
  }
  if (repeated(t.environments.map((e) => e.order)).length) add('environments', 'two environments have the same order');
  const live = t.environments.filter((e) => e.role === 'production').map((e) => e.id);
  if (live.length > 1) add('environments', `more than one environment has the role production: ${live.join(', ')}`);
  const platforms = loadPlatforms();
  for (const group of ['tracker', 'chat', 'forge']) {
    if (t[group] && !Object.hasOwn(platforms[group], t[group].provider)) add(`${group}.provider`, `not a platform this version knows. Known: ${Object.keys(platforms[group]).join(', ')}`);
  }
  for (const v of Object.values(t.tracker?.stateMap ?? {})) {
    if (!ITEM_STATES.includes(v)) { add('tracker.stateMap', `every value must be one of ${ITEM_STATES.join(', ')}`); break; }
  }
  const labels = t.stateLabels ?? [];
  if (labels.some((l) => !STATES[l.kind].includes(l.state))) add('stateLabels', 'names a state the cycle does not have: a label does not make a new one');
  if (repeated(labels.map((l) => `${l.kind} ${l.state}`)).length) add('stateLabels', 'one state has two labels');
  const e2e = t.endToEnd;
  if (e2e && e2e.skip === true && !e2e.reason) add('endToEnd', 'a skip needs a reason');
  if (e2e && e2e.skip === true && e2e.command) add('endToEnd', 'give a command or a skip, not both');
  if (e2e && e2e.skip !== true && !(e2e.command && e2e.results)) add('endToEnd', 'needs command and results, or skip with a reason');
  t.components.forEach((c, i) => {
    if (c.stack === 'custom' && !c.verify) add(`components.${i}`, 'the stack custom needs verify');
  });
  return [...out, ...confirmationProblems(t.confirmations ?? [])];
}

/** Parse and check one tenant file. The parser's own message is never used: it echoes its input. */
export function parseTenant(text, kernel) {
  const refuse = (problems) => ({ tenant: null, problems, unreadable: false });
  let data;
  try { data = JSON.parse(String(text).replace(/^\ufeff/, '')); } catch {
    return refuse([{ path: '', message: `${TENANT_FILE} is not valid JSON` }]);
  }
  const hide = (s) => (kernel.findSecret(s) ? HIDDEN : clean(s, 120));
  const at = (segments) => segments.map(hide).join('.');

  const secrets = strings(data).filter(([, s]) => kernel.findSecret(s))
    .map(([p]) => ({ path: at(p), message: 'holds what looks like a credential. Write the NAME of a variable; the value stays on your platform. The value is not shown here' }));
  const loaded = kernel.loadSchema(data?.schema === WITH_WORDS ? WITH_WORDS : 'tenant.v1');
  const errors = kernel.validate(loaded.schema, data, { schemaDir: loaded.dir }).map((e) => {
    const [, pointer, message] = /^#((?:\/[\s\S]*?)?): ([\s\S]*)$/.exec(e) ?? [null, '', e];
    // "unexpected property "x"" is the one message that quotes the file.
    const named = /^unexpected property "([\s\S]*)"$/.exec(message);
    return {
      path: at(pointer.split('/').filter(Boolean)),
      message: named ? `unknown key "${hide(named[1])}"${needsWords(named[1], pointer) ? `: it needs "schema": "${WITH_WORDS}"` : ''}` : clean(message, 300),
    };
  });
  const problems = [...secrets, ...errors];
  if (!problems.length) problems.push(...crossRules(data));
  return problems.length ? refuse(problems) : { tenant: data, problems: [], unreadable: false };
}

export function readTenant(root, kernel) {
  const file = path.join(root, ...TENANT_FILE.split('/'));
  const unreadable = (message) => ({ tenant: null, unreadable: true, problems: [{ path: '', message }] });
  let text;
  try {
    if (fs.statSync(file).size > MAX_BYTES) return unreadable(`${TENANT_FILE} is larger than ${MAX_BYTES} bytes`);
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    return unreadable(err.code === 'ENOENT' ? `there is no ${TENANT_FILE} in this project` : `${TENANT_FILE} cannot be read (${err.code})`);
  }
  return parseTenant(text, kernel);
}
