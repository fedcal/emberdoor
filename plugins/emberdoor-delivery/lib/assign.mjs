/**
 * `emberdoor delivery assign <item> (--rules <file> [--role <role>] [--component <a,b>] | --to <account id>)` (REQ-DELIV-062).
 *
 * Who could get an item, and why. The why is a rule that a person wrote in a file of the project, or the choice of the person who runs the
 * command, and there is no third one. It counts nothing about anybody: not how fast, how well or how much, and not how many items they
 * have. It reads no record, so it could not. It writes nothing: a person assigns the item in the tracker.
 *
 * The file: { "format": 1, "rules": [{ "id", "account": { "provider", "accountId" }, "component"?, "role"?, "away"?: [{ "from": day, "to": day }] }] }
 *   - The first rule that fits is taken, in the order in which the person wrote them.
 *   - A rule names a component, a role or both. `away` holds the days, both included and in UTC, that the person said they are away.
 *   - A key that is not one of these is refused and not skipped, so nobody can think that a rule on past results counts.
 *
 * The components come from the item in the tracker, which others write, or from `--component`. Only an id of the delivery file is taken.
 *
 * Exit: 0 somebody is proposed; 1 no rule names one person for it; 2 the item, the file or an argument cannot be read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isFile } from './named-files.mjs';
import { isItemKey } from './ids.mjs';
import { openAdapter } from './adapters/index.mjs';
import { readTenant } from './tenant.mjs';
import { sentenceOf } from './messages.mjs';
import { clean, utcSeconds } from './text.mjs';

const NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9:._@-]{0,127}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BYTES = 256 * 1024;
const RULE_KEYS = ['id', 'account', 'component', 'role', 'away'];
const REPORT = { command: 'assign', format: 1, item: null, components: [], role: null, rules: null, proposed: null, because: null, passedOver: [] };
const EXIT = { proposed: 0, nobody: 1, 'could-not-measure': 2 };
const end = (verdict, reason, more = {}) => ({ ...REPORT, ...more, verdict, exitCode: EXIT[verdict], reason });

const isTree = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const matches = (pattern, v) => typeof v === 'string' && pattern.test(v);
const unknownKey = (o, known) => Object.keys(o).find((k) => !known.includes(k));
const isDay = (v) => matches(DAY, v) && new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) === v;

/** The days of an absence, each with its check. */
const ABSENCE = { from: isDay, to: isDay };
const isAbsence = (a) => isTree(a) && !unknownKey(a, Object.keys(ABSENCE)) && Object.entries(ABSENCE).every(([k, good]) => good(a[k])) && a.from <= a.to;
function problemInAway(away) {
  if (!Array.isArray(away)) return 'its `away` is not a list';
  return away.every(isAbsence) ? null
    : 'each entry of `away` is a first and a last day, both written like 2027-01-04, and the last is not before the first';
}

/** Why this rule cannot be used, or null. One bad rule stops the file: the next one would answer in its place. */
function problemInRule(rule, componentIds) {
  if (!isTree(rule)) return 'it is not an object';
  const extra = unknownKey(rule, RULE_KEYS);
  if (extra) return `\`${clean(extra, 60)}\` is not something a rule may look at. A rule names a component, a role and the days somebody is away, and never how fast, how well or how much anybody works`;
  if (!matches(NAME, rule.id)) return 'it has no `id` in small letters, digits and hyphens';
  const { account } = rule;
  if (!isTree(account) || unknownKey(account, ['provider', 'accountId']) || !matches(NAME, account.provider) || !matches(ACCOUNT, account.accountId)) return '`account` is the provider and the account id, not a name';
  if (rule.component === undefined && rule.role === undefined) return 'it names neither a component or a role, so it would hold for everything';
  if (rule.component !== undefined && !componentIds.includes(rule.component)) return 'its component is not in the delivery file';
  if (rule.role !== undefined && !matches(NAME, rule.role)) return 'its role is not a word in small letters';
  return rule.away === undefined ? null : problemInAway(rule.away);
}

function readRules(root, file, componentIds) {
  const parts = file.split(/[\\/]/);
  if (path.isAbsolute(file) || parts.includes('..') || !isFile(root, file)) return { why: 'the file of --rules is not a file of this project' };
  const at = path.join(root, file);
  if (fs.statSync(at).size > MAX_BYTES) return { why: 'the file of --rules is larger than 256 KB' };
  let data;
  try { data = JSON.parse(fs.readFileSync(at, 'utf8')); } catch { return { why: 'the file of --rules is not JSON' }; }
  if (!isTree(data) || data.format !== 1 || !Array.isArray(data.rules) || !data.rules.length || unknownKey(data, ['format', 'rules'])) return { why: 'the file of --rules is { "format": 1, "rules": [...] }, with one rule or more' };
  for (const [i, rule] of data.rules.entries()) {
    const wrong = problemInRule(rule, componentIds);
    if (wrong) return { why: `rule ${i + 1} cannot be used: ${wrong}` };
  }
  const ids = data.rules.map((r) => r.id);
  return new Set(ids).size === ids.length ? { rules: data.rules } : { why: 'two rules have the same `id`' };
}

/** The components of the item: what the person says, or what the tracker says. Words that are no id of the delivery file are not repeated. */
async function componentsFor(ctx, tenant, item, said, componentIds) {
  if (said !== undefined) {
    const list = said.split(',').map((x) => x.trim()).filter(Boolean);
    return list.length && list.every((x) => componentIds.includes(x)) ? { components: list } : { why: `--component names something that is not a component of the delivery file (${componentIds.join(', ')})` };
  }
  const { adapter, reason } = openAdapter('facts', tenant, ctx);
  const answer = adapter?.readItem ? await adapter.readItem(item) : { status: 'could-not-measure', reason };
  if (answer.status !== 'ok') return { why: `the tracker did not give the item: ${sentenceOf(answer.reason) ?? answer.status}. Name its component with --component` };
  const list = Array.isArray(answer.item?.components) ? answer.item.components : [];
  if (!list.length) return { why: 'the tracker gives no component for the item: name it with --component' };
  return list.every((x) => componentIds.includes(x)) ? { components: [...new Set(list)] } : { why: 'a component of the item in the tracker is not one of the delivery file: name the right one with --component' };
}

/** The first rule for one component, and the ones before it whose person is away. */
function firstFor(rules, component, role, today) {
  const passedOver = [];
  for (const rule of rules) {
    const fits = (rule.component === undefined || rule.component === component) && (rule.role === undefined || rule.role === role);
    if (!fits) continue;
    const away = (rule.away ?? []).find((a) => a.from <= today && today <= a.to);
    if (!away) return { rule, passedOver };
    passedOver.push({ rule: rule.id, from: away.from, to: away.to });
  }
  return { rule: null, passedOver };
}

const same = (a, b) => a.provider === b.provider && a.accountId === b.accountId;
const onlyOnce = (list) => list.filter((x, i) => list.findIndex((y) => y.rule === x.rule) === i);

function byRule({ rules, components, role, today }, base) {
  const found = components.map((component) => ({ component, ...firstFor(rules, component, role, today) }));
  const more = { ...base, passedOver: onlyOnce(found.flatMap((f) => f.passedOver)) };
  const without = found.filter((f) => !f.rule).map((f) => f.component);
  if (without.length) return end('nobody', `no rule names somebody who is there for ${without.join(' and ')}${role ? ` and the role ${role}` : ', and no role was given with --role'}: a person chooses, with --to`, more);
  const [first] = found;
  if (!found.every((f) => same(f.rule.account, first.rule.account))) return end('nobody', `the rules name more than one person, by component (${found.map((f) => `${f.component}: rule ${f.rule.id}`).join('; ')}): a person chooses, with --to`, more);
  const { provider, accountId } = first.rule.account;
  return end('proposed', null, { ...more, proposed: { provider, accountId }, because: { kind: 'rule', rule: first.rule.id, component: first.rule.component ?? null, role: first.rule.role ?? null } });
}

export async function assign(ctx, { key: item, rules: file, role, component, to }) {
  if (!isItemKey(item)) return end('could-not-measure', 'that is not the key of an item');
  if ((file === undefined) === (to === undefined)) return end('could-not-measure', 'say either --rules, a file with the rules that a person wrote, or --to, the account that you choose', { item });
  const { tenant, problems } = readTenant(ctx.root, ctx.kernel);
  if (!tenant) return end('could-not-measure', `the delivery file cannot be used: ${problems[0]?.text ?? 'run emberdoor delivery check'}`, { item });
  if (to !== undefined) {
    if (role !== undefined || component !== undefined) return end('could-not-measure', '--role and --component choose among rules: with --to there are none', { item });
    if (!tenant.tracker || !ACCOUNT.test(to)) return end('could-not-measure', tenant.tracker ? 'that is not an account id' : 'the delivery file names no tracker', { item });
    return end('proposed', null, { item, proposed: { provider: tenant.tracker.provider, accountId: to }, because: { kind: 'choice', rule: null, component: null, role: null } });
  }
  if (role !== undefined && !NAME.test(role)) return end('could-not-measure', '--role is a word in small letters, as the rules write it', { item });
  const componentIds = tenant.components.map((c) => c.id);
  const read = readRules(ctx.root, file, componentIds);
  if (read.why) return end('could-not-measure', read.why, { item });
  const of = await componentsFor(ctx, tenant, item, component, componentIds);
  const base = { item, role: role ?? null, rules: file };
  if (of.why) return end('could-not-measure', of.why, base);
  return byRule({ rules: read.rules, components: of.components, role, today: utcSeconds(ctx.now?.()).slice(0, 10) }, { ...base, components: of.components });
}

function whyLine(r) {
  if (r.because.kind === 'choice') return '  because the person who ran this command chose it';
  const what = ['component', 'role'].filter((k) => r.because[k]).map((k) => `${k} ${r.because[k]}`).join(' and ');
  return `  because rule "${r.because.rule}" in ${clean(r.rules, 300)} gives ${what} to this account`;
}

export function renderAssign(r) {
  return [
    ...(r.proposed ? [`${r.item} could go to ${clean(r.proposed.provider)} ${clean(r.proposed.accountId)}`, whyLine(r)] : []),
    ...(r.components.length ? [`  item      component ${r.components.join(', ')}${r.role ? `, role ${r.role}` : ''}`] : []),
    ...r.passedOver.map((p) => `  passed over: rule "${p.rule}", away from ${p.from} to ${p.to} as stated in the file`),
    ...(r.proposed ? ['Nothing was written: a person assigns the item in the tracker. Whether this account can be assigned there was not asked.'] : []),
    `${{ proposed: 'Proposed', nobody: 'Nobody proposed', 'could-not-measure': 'Could not measure' }[r.verdict]}${r.reason ? `: ${r.reason}` : ''} (exit ${r.exitCode})`,
  ].join('\n');
}
