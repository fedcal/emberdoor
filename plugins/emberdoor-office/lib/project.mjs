/**
 * The second source of the office (docs/adr, "the office reads a second source"): what Emberdoor itself wrote
 * in the state folder of one project. It is only read, and only the fields named here come out. The command,
 * the path, the reason and the text of a handoff stay where they are.
 *
 * It imports no part of Node, because the pane has none: a reader is passed in with
 *   text(file)  the text of a file, or null when there is none (it throws when it cannot be read)
 *   list(dir)   [{ name, folder, at }], `at` the time of the last change in milliseconds, or null
 *   join(...parts)
 */
import { isName } from './office-event.mjs';
import { STATE_DIRS } from './names.mjs';

const GATES = ['gate_blocked', 'gate_escalated', 'gate_override_used', 'gate_not_verified', 'subagent_return'];
const COUNTS = ['input', 'output', 'cacheRead', 'cacheCreation'];
const STATUSES = ['complete', 'partial', 'awaiting-reply', 'blocked', 'in-progress'];
const SCOPES = ['wave', 'workflow'];
const BASES = ['measured', 'estimated'];
const PRICES = { input: 'inputPerMTok', output: 'outputPerMTok', cacheRead: 'cacheReadPerMTok', cacheCreation: 'cacheWritePerMTok' };
const MOST_HANDOFFS = 200;

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value) => (Number.isFinite(value) && value >= 0 ? value : null);
const named = (value) => (isName(value) ? value : null);
const known = (value) => (isName(value) && value !== 'none' ? value : null);

/** The budgets that the end of a session found passed; one that is not written as the kernel writes it is left out. */
const passedIn = (list) => (Array.isArray(list) ? list : []).filter((b) => isObject(b) && SCOPES.includes(b.scope) && BASES.includes(b.basis) && count(b.used) !== null && count(b.limit) !== null)
  .map((b) => ({ budget: named(b.budget), scope: b.scope, used: b.used, limit: b.limit, basis: b.basis }));

/** One line of the project's metrics, reduced to what a panel may show, or null. */
export function readMetric(raw) {
  if (!isObject(raw) || typeof raw.ts !== 'string' || Number.isNaN(Date.parse(raw.ts))) return null;
  const ts = new Date(Date.parse(raw.ts)).toISOString();
  if (GATES.includes(raw.kind)) {
    const gate = raw.kind === 'subagent_return' ? 'subagent-firewall' : named(raw.gate);
    if (!gate) return null;
    return { what: raw.kind === 'subagent_return' ? 'return' : 'gate', ts, kind: raw.kind, gate, session: known(raw.session), agentType: known(raw.agentType ?? raw.agent), toolUseId: known(raw.toolUseId), tokens: count(raw.tokens) };
  }
  if (raw.kind === 'usage') {
    return { what: 'usage', ts, session: known(raw.session), agent: known(raw.agent), model: named(raw.model), source: named(raw.source), ...Object.fromEntries(COUNTS.map((k) => [k, count(raw[k])])) };
  }
  if (raw.kind === 'session_end') {
    const passed = passedIn(raw.budgetWarnings);
    return passed.length === 0 ? null : { what: 'budget', ts, session: known(raw.session), passed };
  }
  if (raw.kind === 'context_pressure') {
    const percent = count(raw.percent);
    // The figure of an agent whose id cannot be shown is left out: without the id it would pass for the one of the session.
    if (percent === null || percent > 100 || (raw.agentId !== undefined && !known(raw.agentId))) return null;
    return { what: 'context', ts, session: known(raw.session), percent, agentId: raw.agentId ?? null, agentType: known(raw.agent) };
  }
  if (raw.kind === 'memory_recall') return { what: 'facts', ts, session: known(raw.session), ids: (Array.isArray(raw.ids) ? raw.ids : []).filter(isName) };
  return null;
}

/** Lines are added and never changed, so a half-written last line is only a line to read later. */
const metricsOf = (text) => text.split('\n').map((line) => readMetric(parse(line))).filter(Boolean);

function readHandoff(doc, wave, at) {
  if (!isObject(doc) || doc.schema !== 'handoff.v2' || !STATUSES.includes(doc.status)) return null;
  const to = (Array.isArray(doc.to) ? doc.to : []).map(named);
  return { wave: named(wave), from: named(doc.producedBy), to: to.filter(Boolean), unnamed: to.filter((n) => !n).length, status: doc.status, at };
}
const signalsIn = (doc) => (Array.isArray(doc) ? doc : [doc]).filter((s) => isObject(s) && s.schema === 'signal.v1');

/** Handoffs and signals of the blackboard, or null for both when there is no blackboard. */
async function readBlackboard(reader, base) {
  const waves = await reader.list(reader.join(base, 'blackboard'));
  if (waves === null) return { handoffs: null, signals: null, unread: 0 };
  const found = { handoffs: [], signals: 0, unread: 0 };
  for (const wave of waves.filter((w) => w.folder)) {
    const files = (await reader.list(reader.join(base, 'blackboard', wave.name))) ?? [];
    for (const file of files.filter((f) => !f.folder && f.name.endsWith('.json'))) {
      let doc = null;
      try { doc = parse((await reader.text(reader.join(base, 'blackboard', wave.name, file.name))) ?? ''); } catch { /* counted below */ }
      if (doc === null) found.unread += 1;
      const handoff = readHandoff(doc, wave.name, file.at);
      if (handoff) found.handoffs.push(handoff);
      found.signals += signalsIn(doc).filter((s) => !isObject(s.disposition)).length;
    }
  }
  return { ...found, handoffs: found.handoffs.sort((a, b) => a.at - b.at).slice(-MOST_HANDOFFS) };
}

/** The prices the user wrote, by model. A model whose prices are all zero has none: zeros are the template's blanks. */
function readPrices(doc) {
  if (!isObject(doc?.models) || typeof doc.currency !== 'string' || !/^[A-Z]{3}$/.test(doc.currency)) return null;
  const models = Object.entries(doc.models).filter(([name, p]) => isName(name) && isObject(p) && Object.values(PRICES).every((k) => count(p[k]) !== null) && Object.values(PRICES).some((k) => p[k] > 0));
  return { currency: doc.currency, asOf: /^\d{4}-\d\d-\d\d$/.test(doc.asOf ?? '') ? doc.asOf : null, models: Object.fromEntries(models.map(([name, p]) => [name, Object.fromEntries(COUNTS.map((k) => [k, p[PRICES[k]]]))])) };
}

const readBudgets = (config) => (isObject(config?.tokenBudgets) ? Object.keys(config.tokenBudgets).filter((k) => !k.startsWith('_')).length : 0);
const lines = (text) => text.split('\n').filter((l) => l.trim() !== '').length;

/** The state folder in use: the newest name that has a configuration, else the oldest that exists. */
async function stateFolder(reader, root) {
  const bases = [];
  for (const name of STATE_DIRS) if ((await reader.list(reader.join(root, name))) !== null) bases.push(reader.join(root, name));
  const set = [];
  for (const base of bases) if ((await reader.text(reader.join(base, 'config.json')).catch(() => null)) !== null) set.push(base);
  return set.at(-1) ?? bases[0] ?? null;
}

/** What the project's configuration says of the office; null for what it does not say or says wrongly. */
export async function readSettings(reader, root) {
  const base = await stateFolder(reader, root);
  const said = base === null ? null : parse((await reader.text(reader.join(base, 'config.json')).catch(() => null)) ?? '')?.office;
  const seconds = isObject(said) ? said.notifyAfterSeconds : null;
  return {
    notify: isObject(said) && said.notify === true,
    notifyAfterSeconds: Number.isFinite(seconds) && seconds >= 5 && seconds <= 3600 ? seconds : null,
    quietHours: isObject(said) && typeof said.quietHours === 'string' ? said.quietHours : null,
  };
}

const optional = (reader, base) => async (...parts) => { try { return await reader.text(reader.join(base, ...parts)); } catch { return undefined; } };
/** What was measured, or null when nothing was or it could not be read. */
async function metricsIn(reader, base) {
  const text = optional(reader, base);
  const [older, current] = [await text('metrics', 'events.1.jsonl'), await text('metrics', 'events.jsonl')];
  return current === undefined || (current === null && !older) ? null : metricsOf(`${older ?? ''}\n${current ?? ''}`);
}
/** Only the metrics of a project, for who follows them. */
export async function readMetrics(reader, root) {
  const base = await stateFolder(reader, root);
  return base === null ? null : metricsIn(reader, base);
}

/** Everything the panels need about a project, with null for what could not be measured. */
export async function readProject(reader, root) {
  const base = await stateFolder(reader, root);
  const nothing = { state: 'none', metrics: null, handoffs: null, signals: null, candidates: null, prices: null, budgets: 0, unread: 0 };
  if (base === null) return nothing;
  const text = optional(reader, base);
  const candidates = await text('scratch', 'corrections', 'candidates.jsonl');
  const prices = readPrices(parse((await text('economics', 'pricing.json')) ?? (await reader.text(reader.join(root, 'pricing.json')).catch(() => null)) ?? ''));
  return {
    state: 'read',
    metrics: await metricsIn(reader, base),
    ...(await readBlackboard(reader, base)),
    candidates: candidates === undefined ? null : lines(candidates ?? ''),
    prices,
    budgets: readBudgets(parse((await text('config.json')) ?? '')),
  };
}
