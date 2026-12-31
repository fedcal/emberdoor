/**
 * `emberdoor statusline` (ROADMAP M66, REQ-ECCP-026): one line for the `statusLine` of Claude Code. It says what
 * is otherwise not seen: whether the gates are on, the last one that spoke in this session, how many lessons
 * wait, how full the context is, which token budgets were passed and, when the agent office is on, how many
 * agents asked the person and were not heard of since.
 *
 * Claude Code gives the session on stdin (https://code.claude.com/docs/en/statusline, read on 2026-12-31). What
 * is not there is left out or said, never shown as 0. It always exits 0: a line that fails would hide itself.
 * It is the only thing that knows how full the context is, so it writes that down for the office to show.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { config, isName, paths, recordMetric } from './emberdoor.mjs';
import { STATUS_LINE } from './statusline-setting.mjs';
import { pendingCount } from './corrections.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots, unreadSettings } from './plugins.mjs';
import { budgetUse, isPassed, readEvents, summarizeUsage, waveEstimate } from './usage.mjs';

export const WIDTH = 120;
const OFFICE = 'emberdoor-office';
/** Shares of the context window at which the word changes; the office uses the same ones. */
const LEVELS = [[85, 'high'], [60, 'rising'], [0, 'low']];
const SAYS = { gate_blocked: 'last stop', gate_escalated: 'last question' };

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const percentOf = (input) => {
  const value = input?.context_window?.used_percentage;
  return typeof value === 'number' && value >= 0 && value <= 100 ? Math.round(value) : null;
};

function since(ts, now) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(ts)) / 60_000));
  if (minutes < 1) return 'just now';
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}

/** The module of a plugin that is installed and enabled, or null. Found as `runPluginCommand` finds it. */
export async function officeModule(root, pluginsDir = defaultPluginsDir()) {
  const found = pluginRoots(pluginsDir).find((p) => p.name === OFFICE);
  const enabled = enabledPluginNames({ root });
  const file = found && path.join(found.root, 'lib', 'cli.mjs');
  if (!file || !fs.existsSync(file) || unreadSettings({ root }).length > 0 || enabled === null || !enabled.has(OFFICE)) return null;
  return import(pathToFileURL(file).href);
}

/** Which token budgets were passed, `[]` when the project sets none. What nobody measured is said, never taken as kept. */
function budgetPart(root, events) {
  const budgets = config(root).tokenBudgets;
  if (Object.keys(budgets).length === 0) return [];
  const all = budgetUse(budgets, summarizeUsage(events), waveEstimate(root));
  const known = all.filter((b) => b.basis !== null);
  if (known.length === 0) return ['budgets: not measured'];
  const unknown = all.length - known.length;
  return [`budgets: ${known.filter(isPassed).length} of ${all.length} passed (${[...new Set(known.map((b) => b.basis))].sort().reverse().join(' and ')})${unknown ? `, ${unknown} not measured` : ''}`];
}

/** The parts of the line, in the order in which they are given up when there is no room: the last goes first. */
export function partsOf({ input, root, events, asked, now }) {
  if (!fs.existsSync(paths(root).base)) return ['Emberdoor: not set up in this project'];
  const session = typeof input?.session_id === 'string' ? input.session_id : null;
  const last = session === null ? undefined : events.findLast((e) => e.session === session && Object.hasOwn(SAYS, e.kind));
  const percent = percentOf(input);
  const lessons = pendingCount(root);
  const unread = unreadSettings({ root }).map((f) => f.name);
  return [
    `Emberdoor gates: ${config(root).enforcement}`,
    ...(unread.length > 0 ? [`not read: ${unread.join(', ')}`] : []),
    ...(asked ? [`asked you, no news since: ${asked}`] : []),
    `context: ${percent === null ? 'not measured' : `${percent}% ${LEVELS.find(([from]) => percent >= from)[1]}`}`,
    ...budgetPart(root, events),
    ...(last ? [`${SAYS[last.kind]}: ${isName(last.gate) ? last.gate : 'a gate'} ${since(last.ts, now)}`] : []),
    ...(lessons > 0 ? [`lessons to look at: ${lessons}`] : []),
  ];
}

export function lineOf(parts, width = WIDTH) {
  const kept = parts.reduce((all, part) => ([...all, part].join(' | ').length <= width ? [...all, part] : all), []);
  return (kept.length > 0 ? kept.join(' | ') : parts[0]).slice(0, width);
}

/** Writes how full the context is, when it changed since the last time for this session. */
function remember(root, input, events) {
  const percent = percentOf(input);
  if (percent === null || typeof input?.session_id !== 'string' || !fs.existsSync(paths(root).base)) return;
  const before = events.findLast((e) => e.kind === 'context_pressure' && e.session === input.session_id);
  if (before?.percent !== percent) recordMetric(root, { kind: 'context_pressure', session: input.session_id, percent });
}

export async function statuslineCommand(args, { root, stdin = () => fs.readFileSync(0, 'utf8'), out = console.log, now = Date.now(), office = officeModule }) {
  if (args.length > 0) {
    out('Use: emberdoor statusline   (Claude Code gives it the session on stdin). To use it, run `emberdoor profile --statusline`, which shows the change first, or add this to your settings.json yourself:');
    out(JSON.stringify({ statusLine: STATUS_LINE }, null, 2));
    return args[0] === '--help' ? 0 : 2;
  }
  try {
    let text = '';
    try { text = stdin(); } catch { /* no stdin: the line says what it can */ }
    const input = parse(text);
    const events = fs.existsSync(paths(root).base) ? readEvents(root) : [];
    let asked = null;
    try { asked = (await office(root))?.askedCount() ?? null; } catch { /* the office is a help, not a condition */ }
    out(lineOf(partsOf({ input, root, events, asked, now })));
    remember(root, input, events);
  } catch (e) { out(`Emberdoor: the status could not be read (${e.code ?? e.name})`); }
  return 0;
}

/** For `emberdoor doctor`: only when the project asked for notifications. `[]` when it did not. */
export async function noticeChecks(root, { office = officeModule } = {}) {
  let module;
  try { module = await office(root); } catch { module = null; }
  if (!module || !(await module.noticeSettings(root)).on) return [];
  const found = module.notifierOf();
  return [found
    ? { status: 'ok', label: `notifications of the agent office go through ${found.program}` }
    : { status: 'note', label: 'notifier unavailable: the agent office uses the bell of the terminal', detail: 'office.notify is on, and this system has no notifier that can be used' }];
}
