/**
 * Measured token accounting (M69). Node standard library only.
 *
 * Two sources, both read as FILES, never over the network:
 *   - OTLP/JSON metrics written by a file exporter (an OpenTelemetry Collector `file`
 *     exporter, one ExportMetricsServiceRequest per line). Names and attributes are the
 *     documented Claude Code metrics `claude_code.token.usage` and `claude_code.cost.usage`.
 *   - Session transcripts under ~/.claude/projects. The `message.usage` shape was observed on
 *     the maintainer's machine on 2026-11-30; it is NOT documented, so it is a fallback.
 *
 * Counts, never content: every event passes through `toUsageEvent`, a key allowlist. A prompt,
 * a response or a tool argument has no path into events.jsonl because no reader here ever
 * copies a field that is not named below.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { estimateTokens, isName, modelText, metricsFiles, paths, readableLog, recordMetric } from './emberdoor.mjs';
import { checkWritable, readInside, safeAppend } from './safe-write.mjs';
export { validateTokenBudgets, budgetUse, budgetWarnings, isPassed, STOP_UNENFORCEABLE } from './token-budgets.mjs';

export const USAGE_KEYS = ['session', 'agent', 'skill', 'plugin', 'model', 'source', 'wave', 'workflow',
  'input', 'output', 'cacheRead', 'cacheCreation', 'batch'];
export const MODEL_SWITCH_KEYS = ['session', 'from', 'to', 'via'];
const COUNT_KEYS = ['input', 'output', 'cacheRead', 'cacheCreation'];
const SOURCES = ['otel', 'transcript'];
const SWITCH_VIA = ['command', 'picker', 'sdk', 'auto', 'resume'];

function pick(raw, keys) {
  const out = {};
  for (const k of keys) if (raw[k] !== undefined) out[k] = raw[k];
  return out;
}

/** Reduce anything to an allowlisted, validated usage event, or null if it carries no counts. */
export function toUsageEvent(raw) {
  const src = pick(raw ?? {}, USAGE_KEYS);
  const out = { kind: 'usage' };
  for (const k of USAGE_KEYS) {
    const v = src[k];
    if (v === undefined) continue;
    if (COUNT_KEYS.includes(k)) {
      if (Number.isFinite(v) && v >= 0) out[k] = Math.round(v);
    } else if (k === 'model') {
      // Never dropped: the totals by model must add up to the total.
      if (typeof v === 'string' && v) out.model = modelText(v);
    } else if (isName(v) && (k !== 'source' || SOURCES.includes(v))) {
      out[k] = v;
    }
  }
  return COUNT_KEYS.some((k) => k in out) ? out : null;
}

export function toModelSwitchEvent(input) {
  const raw = { session: input.session_id, from: input.from_model, to: input.to_model,
    via: input.source ?? input.switch_source };
  const out = { kind: 'model_switch' };
  for (const k of MODEL_SWITCH_KEYS) {
    const v = raw[k];
    if ((k === 'from' || k === 'to') && typeof v === 'string' && v) { out[k] = modelText(v); continue; }
    if (!isName(v)) continue;
    if (k === 'via' && !SWITCH_VIA.includes(v)) continue;
    out[k] = v;
  }
  return out;
}

/* ------------------------------------------------------------- OTLP/JSON */

const TYPE_TO_KEY = { input: 'input', output: 'output', cacheRead: 'cacheRead', cacheCreation: 'cacheCreation' };

function attrs(list) {
  const out = {};
  for (const a of list ?? []) {
    const v = a?.value ?? {};
    out[a.key] = v.stringValue ?? v.intValue ?? v.doubleValue ?? v.boolValue;
  }
  return out;
}

/**
 * Parse OTLP/JSON metrics (whole document or one request per line) into usage events, one per
 * (session, agent, skill, plugin, model) group. Data points are summed, so export with DELTA
 * temporality (OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE=delta); cumulative output would
 * count every interval again.
 */
export function parseOtlpMetrics(text) {
  const docs = [];
  const whole = tryJson(text);
  if (whole) docs.push(whole);
  else for (const line of text.split('\n')) { const d = line.trim() && tryJson(line); if (d) docs.push(d); }
  const groups = new Map();
  for (const doc of docs) {
    for (const rm of doc.resourceMetrics ?? []) {
      for (const sm of rm.scopeMetrics ?? []) {
        for (const m of sm.metrics ?? []) {
          if (m.name !== 'claude_code.token.usage') continue;
          for (const dp of m.sum?.dataPoints ?? m.gauge?.dataPoints ?? []) {
            const a = attrs(dp.attributes);
            const key = TYPE_TO_KEY[a.type];
            const n = Number(dp.asInt ?? dp.asDouble);
            if (!key || !Number.isFinite(n)) continue;
            const g = { session: a['session.id'] ?? a.session_id, agent: a['agent.name'], skill: a['skill.name'],
              plugin: a['plugin.name'], model: a.model, source: 'otel' };
            const id = JSON.stringify([g.session, g.agent, g.skill, g.plugin, g.model]);
            const cur = groups.get(id) ?? g;
            cur[key] = (cur[key] ?? 0) + n;
            groups.set(id, cur);
          }
        }
      }
    }
  }
  return [...groups.values()].map(toUsageEvent).filter(Boolean);
}

/* ------------------------------------------------------------ transcript */

/**
 * Parse a session transcript: only `message.id`, `message.model`, `message.usage` counts and the
 * session id of assistant lines are read. One API reply can span several lines that repeat the
 * same usage, so the last line per message id wins. Subagent transcripts live in their own
 * files and carry no agent name here, so per-agent figures need the OTLP source.
 */
export function parseTranscript(text) {
  return grouped(repliesOf(text).values());
}

/** One entry per reply, by the message id the transcript carries: the last line of a reply wins. */
function repliesOf(text, file = '') {
  const byMsg = new Map();
  for (const line of text.split('\n')) {
    const o = line.trim() && tryJson(line);
    const u = o?.type === 'assistant' ? o.message?.usage : null;
    if (!u) continue;
    // A line with neither id nor uuid is told apart by its file and its own text.
    byMsg.set(o.message.id ?? o.uuid ?? `${file}\n${line.trim()}`, {
      session: o.sessionId, model: o.message.model, source: 'transcript',
      input: u.input_tokens, output: u.output_tokens,
      cacheRead: u.cache_read_input_tokens, cacheCreation: u.cache_creation_input_tokens,
    });
  }
  return byMsg;
}

function grouped(replies) {
  const groups = new Map();
  for (const m of replies) {
    const id = `${m.session}|${m.model}`;
    const cur = groups.get(id) ?? { session: m.session, model: m.model, source: 'transcript' };
    for (const k of COUNT_KEYS) if (Number.isFinite(m[k])) cur[k] = (cur[k] ?? 0) + m[k];
    groups.set(id, cur);
  }
  return [...groups.values()].map(toUsageEvent).filter(Boolean);
}

function tryJson(s) { try { return JSON.parse(s); } catch { return null; } }

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * `otel`, `transcript` or `unknown`, decided by the SHAPE of the first record that has one: an
 * object with its own top-level `resourceMetrics` is an OTLP export, an object with a string
 * `type` is a transcript line. It used to be `text.includes('resourceMetrics')`, so the
 * transcript of any session that read or edited this file was parsed as OTLP and recorded
 * nothing (issue #157, REQ-BENCH-E-006: 2 of 193 real transcripts).
 */
export function detectUsageFormat(text) {
  const whole = tryJson(text);
  const records = whole !== null ? [whole] : text.split('\n').map((l) => (l.trim() ? tryJson(l) : null));
  for (const r of records) {
    if (!isRecord(r)) continue;
    if (Object.hasOwn(r, 'resourceMetrics')) return 'otel';
    if (typeof r.type === 'string') return 'transcript';
  }
  return 'unknown';
}

const batchOf = (hash) => hash.digest('hex').slice(0, 16);

/**
 * The longest beginning of `text`, ended at a line, that was ingested before: a transcript and a metrics
 * export grow by appending. It may have been read with or without its last newline.
 */
function ingestedPrefix(text, batches) {
  const hash = crypto.createHash('sha256');
  let prefix = '';
  let from = 0;
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', from)) {
    hash.update(text.slice(from, at));
    if (batches.has(batchOf(hash.copy()))) prefix = text.slice(0, at);
    hash.update('\n');
    if (batches.has(batchOf(hash.copy()))) prefix = text.slice(0, at + 1);
    from = at + 1;
  }
  return prefix;
}

const groupOf = (e) => JSON.stringify([e.source, e.session, e.agent, e.skill, e.plugin, e.model]);

/** What `events` count beyond `counted`, group by group; a group with nothing more is left out. */
function beyond(events, counted) {
  const had = new Map(counted.map((e) => [groupOf(e), e]));
  return events.flatMap((e) => {
    const before = had.get(groupOf(e));
    if (!before) return [e];
    const more = { ...e };
    for (const k of COUNT_KEYS) if (k in more) more[k] = Math.max(more[k] - (before[k] ?? 0), 0);
    return COUNT_KEYS.some((k) => more[k] > 0) ? [more] : [];
  });
}

/*
 * What has been counted, beside the events: `{ b }` the content hash of an ingested source, and `{ r, c }`
 * the counts recorded for one reply, under a hash of its message id. It rolls over like the events do.
 */
const LEDGER = 'replies.jsonl';
const LEDGER_ROLLED = 'replies.1.jsonl';
const LEDGER_MAX_BYTES = 5 * 1024 * 1024;
const replyKey = (id) => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 16);

function readLedger(root) {
  const batches = new Set();
  const replies = new Map();
  for (const name of [LEDGER_ROLLED, LEDGER]) {
    for (const line of (readInside(root, path.join(paths(root).metrics, name)) ?? '').split('\n')) {
      const entry = line.trim() && tryJson(line);
      if (entry?.b) batches.add(entry.b);
      if (entry?.r && Array.isArray(entry.c)) replies.set(entry.r, Object.fromEntries(COUNT_KEYS.map((k, i) => [k, entry.c[i] ?? 0])));
    }
  }
  return { batches, replies };
}

/**
 * The part of a transcript not yet counted, reply by reply, however the file was changed since. Returns
 * null when that cannot be known: an earlier version, which kept no reply ids, recorded this session, and
 * the file is not an addition to what it read.
 */
function newReplies(text, earlier, ledger, recorded, file) {
  const before = earlier ? repliesOf(earlier, file) : new Map();
  const all = [...repliesOf(text, file)].map(([id, reply]) => ({ key: replyKey(id), reply }));
  const had = new Map([...before].map(([id, reply]) => [replyKey(id), reply]));
  const unkeyed = recorded.filter((e) => e.source === 'transcript' && !ledger.batches.has(e.batch));
  if (!earlier && unkeyed.length && all.some(({ reply }) => unkeyed.some((e) => e.session === reply.session))
    && !all.some(({ key }) => ledger.replies.has(key))) return null;
  const counts = [];
  const fresh = all.flatMap(({ key, reply }) => {
    const done = ledger.replies.get(key) ?? had.get(key);
    const more = { ...reply };
    for (const k of COUNT_KEYS) if (Number.isFinite(more[k])) more[k] = Math.max(more[k] - (done?.[k] ?? 0), 0);
    counts.push({ r: key, c: COUNT_KEYS.map((k) => Math.max(reply[k] ?? 0, done?.[k] ?? 0)) });
    return done && !COUNT_KEYS.some((k) => more[k] > 0) ? [] : [more];
  });
  return { events: grouped(fresh), counts };
}

const UNKNOWABLE = 'no reply ids were kept when this session was recorded, so it cannot be told whether this file '
  + 'was already read. To count again from the start: emberdoor usage ingest --rebuild <every file of the sessions>';

/**
 * True when a total may hold a reply twice: records without reply ids, from more than one reading, or
 * beside newer ones (a fork of an old session repeats its replies). Which did cannot be told.
 */
export function totalsMayBeHigh(root) {
  const { batches } = readLedger(root);
  const usage = readEvents(root).filter((e) => e.kind === 'usage');
  const old = new Set(usage.filter((e) => !batches.has(e.batch)).map((e) => e.batch));
  return old.size > 1 || (old.size === 1 && usage.some((e) => e.source === 'transcript' && batches.has(e.batch)));
}

/**
 * Detect the format, parse, label with an optional wave/workflow, and append each count once: the same
 * content is not recorded again, and a file that has grown since records only what was added.
 * Throws the file-system error when `file` cannot be read; the caller reports it. Returns
 * `{ format, written, duplicate }`: `format` "unknown" or `written` 0 means nothing was recorded,
 * and it is the caller's job to say so (a file that measured nothing is never a success line).
 */
export function ingestUsageFile(root, file, { wave, workflow } = {}) {
  const text = fs.readFileSync(file, 'utf8');
  const format = detectUsageFormat(text);
  if (format === 'unknown') return { format, written: 0, duplicate: false };
  const batch = crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
  const recorded = readEvents(root).filter((e) => e.kind === 'usage');
  const ledger = readLedger(root);
  const batches = new Set([...recorded.map((e) => e.batch), ...ledger.batches]);
  const duplicate = { format, written: 0, duplicate: true };
  if (batches.has(batch)) return duplicate;
  const earlier = ingestedPrefix(text, batches);
  let events;
  let counts = [];
  if (format === 'otel') events = earlier ? beyond(parseOtlpMetrics(text), parseOtlpMetrics(earlier)) : parseOtlpMetrics(text);
  else {
    const found = newReplies(text, earlier, ledger, recorded, path.resolve(file));
    if (!found) return { format, written: 0, duplicate: false, notCounted: UNKNOWABLE };
    ({ events, counts } = found);
  }
  if (!events.length) return earlier || counts.length ? duplicate : { format, written: 0, duplicate: false };
  const file_ = (name) => path.join(paths(root).metrics, name);
  checkWritable(root, file_('events.jsonl')); // recordMetric never throws
  // The ledger first: a count that is missed is better than one made twice.
  safeAppend(root, file_(LEDGER), `${[{ b: batch }, ...counts].map((e) => JSON.stringify(e)).join('\n')}\n`,
    { maxBytes: LEDGER_MAX_BYTES, rolled: LEDGER_ROLLED });
  for (const e of events) {
    recordMetric(root, toUsageEvent({ ...e, batch, wave, workflow }));
  }
  return { format, written: events.length, duplicate: false };
}

/* ------------------------------------------------------------ accounting */

export function readEvents(root) {
  const out = [];
  for (const f of metricsFiles(root).reverse()) {
    const log = readableLog(root, f);
    if (!log) continue;
    for (const line of fs.readFileSync(log, 'utf8').split('\n')) { const e = line.trim() && tryJson(line); if (e) out.push(e); }
  }
  return out;
}

function folderTokens(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, e) => {
    const file = path.join(dir, e.name);
    return total + (e.isDirectory() ? folderTokens(file) : estimateTokens(fs.readFileSync(file, 'utf8')));
  }, 0);
}
/** The tokens in the files a wave left on the blackboard: the estimate for a budget nobody measured. */
export const waveEstimate = (root) => (name) => folderTokens(path.join(paths(root).blackboard, name));

const sum = (rows, k) => rows.reduce((n, r) => n + (r[k] ?? 0), 0);
const hasCache = (rows) => rows.some((r) => r.cacheRead !== undefined || r.cacheCreation !== undefined);

/**
 * Totals per session, agent, model, wave and workflow, all `measured`. A session seen through the
 * OTLP source is not also counted from its transcript: the same tokens would appear twice.
 */
export function summarizeUsage(events) {
  const usage = events.filter((e) => e.kind === 'usage');
  const otelSessions = new Set(usage.filter((e) => e.source === 'otel').map((e) => e.session));
  const rows = usage.filter((e) => e.source !== 'transcript' || !otelSessions.has(e.session));
  const group = (key) => {
    const m = new Map();
    for (const r of rows) { const k = r[key]; if (k) m.set(k, [...(m.get(k) ?? []), r]); }
    return Object.fromEntries([...m].map(([k, rs]) => [k, totals(rs)]));
  };
  return { basis: 'measured', events: rows.length, total: totals(rows), bySession: group('session'),
    byAgent: group('agent'), byModel: group('model'), byPlugin: group('plugin'), bySkill: group('skill'),
    byWave: group('wave'), byWorkflow: group('workflow') };
}

function totals(rows) {
  const t = { input: sum(rows, 'input'), output: sum(rows, 'output'), cacheRead: sum(rows, 'cacheRead'),
    cacheCreation: sum(rows, 'cacheCreation') };
  t.cacheReadRatio = cacheReadRatio(rows, t);
  return t;
}

/** Cache-read tokens over all input tokens, or `could-not-measure` when no source exposed cache counts. */
function cacheReadRatio(rows, t) {
  if (!hasCache(rows)) return 'could-not-measure';
  const all = t.input + t.cacheRead + t.cacheCreation;
  return all ? Math.round((t.cacheRead / all) * 1000) / 1000 : 'could-not-measure';
}

