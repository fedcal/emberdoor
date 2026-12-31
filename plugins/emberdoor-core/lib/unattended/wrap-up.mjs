/**
 * The account of a run with nobody present (ROADMAP M136, REQ-K410B-029): what it wrote, what it was allowed to
 * do, what waits, what it cost, and which of its files await a professional. A program writes it, not the agent.
 *
 *   wrapUp(root, run, { exit, session })   closes the run and returns the record it wrote. `session`: lib/unattended/session-output.mjs
 *
 * FILES are those git knows or does not ignore whose content or place changed after the start. An ignored file,
 * a deleted one and a file outside the project are not listed; without git the list is not measured (null).
 * TOKENS are what Claude Code reported in its JSON output, or null. The budget is compared and never enforced
 * while the run goes on: no hook is known to stop a session at a number of tokens.
 * A REGULATED OUTPUT is a file the sheet names, or one that carries the notice of a reserved act or claims one.
 * It gets the notice when it is text without it, and its state is always "awaiting a professional": nothing in a
 * run can sign (lib/decisions.mjs), and a signature given before holds for the content it had then.
 */
import fs from 'node:fs';
import path from 'node:path';
import { findClaims, loadActs, missingNotices, stampNotices } from '../reserved-acts.mjs';
import { runGit } from '../safe-git.mjs';
import { readInside, safeMkdir, safeWrite } from '../safe-write.mjs';
import { stateBase } from '../state-folders.mjs';
import { folder, heldRows, hold, ledger, parseRun, readRun, removeSigns, sheetFolder, updateRun } from './store.mjs';

export const AWAITING = 'awaiting a professional';
const TEXT = /^\.(?:md|mdx|markdown|txt|html?)$/i;

export function changedFiles(root, since) {
  let listed;
  try { listed = runGit(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']); } catch { return null; }
  const own = path.relative(root, folder(root)).split(path.sep).join('/');
  return [...new Set(listed.split('\0').filter(Boolean))].filter((f) => {
    if (f.startsWith(`${own}/`)) return false;
    try { return fs.lstatSync(path.join(root, f)).ctimeMs >= since; } catch { return false; }
  }).sort();
}

function actsOf(root, file, sheet, acts) {
  const named = (sheet.regulated ?? []).filter((r) => path.posix.normalize(r.path.replaceAll('\\', '/')) === file).map((r) => r.act);
  const ext = path.extname(file);
  let text = null;
  if (TEXT.test(ext)) try { text = readInside(root, path.join(root, file)); } catch { /* named only */ }
  const found = text === null ? [] : [...findClaims(text, acts).map((c) => c.act), ...acts.filter((a) => !missingNotices(text, [a.id], ext).length).map((a) => a.id)];
  return { ids: [...new Set([...named, ...found])], text, ext };
}

function awaiting(root, files, sheet) {
  const { acts } = loadActs();
  const all = [...new Set([...files, ...(sheet.regulated ?? []).map((r) => path.posix.normalize(r.path.replaceAll('\\', '/'))).filter((f) => fs.existsSync(path.join(root, f)))])];
  return all.flatMap((file) => {
    const { ids, text, ext } = actsOf(root, file, sheet, acts);
    if (!ids.length) return [];
    let notice = 'not a text file: add it by hand';
    if (text !== null) {
      const stamped = stampNotices(text, ids, ext);
      if (stamped !== text) safeWrite(root, path.join(root, file), stamped);
      notice = 'in the file';
    }
    return [{ file, acts: ids, state: AWAITING, notice }];
  });
}

/** What Claude Code said it used, or null. Every part counts: what is read from a cache is also paid for. */
export function tokensOf(usage) {
  const parts = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].map((k) => usage?.[k]);
  return Number.isFinite(parts[0]) && Number.isFinite(parts[1]) ? parts.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) : null;
}

function ledgerRows(root, run) {
  const file = path.join(stateBase(root), 'audit', 'actions.jsonl');
  if (!fs.existsSync(file)) return [];
  return (readInside(root, file) ?? '').split('\n').flatMap((l) => { try { const r = JSON.parse(l); return r.run === run ? [r] : []; } catch { return []; } });
}

/** How each allowed action ended, as the session said, in the ledger beside the line written before it. */
function recordEnds(root, run, ended) {
  const rows = ledgerRows(root, run);
  const known = new Set(rows.filter((r) => r.phase === 'post').map((r) => r.toolUseId));
  for (const { ts, phase, outcome, ...row } of rows.filter((r) => r.phase === 'pre' && r.toolUseId && ended.has(r.toolUseId) && !known.has(r.toolUseId))) {
    ledger(root, { ...row, phase: 'post', outcome: ended.get(row.toolUseId) ? 'failed' : 'performed' });
  }
}

const NOTHING = { ended: new Map(), denials: [], usage: null };
export function wrapUp(root, run, { exit = null, session = NOTHING } = {}) {
  const record = readRun(root, run);
  if (!record) throw new Error(`no run ${run} was started here`);
  const { name, n } = parseRun(run);
  const endedAt = record.endedAt ?? new Date().toISOString();
  const files = changedFiles(root, Date.parse(record.startedAt));
  recordEnds(root, run, session.ended);
  // What Claude Code refused by itself waits as well. The same call, held by a gate before, is one line.
  for (const { tool, input } of session.denials) hold(root, { run, tool, input, cls: 'not in the sheet', why: 'Claude Code refused it: the sheet does not list it, or a question could not be answered' });
  const rows = ledgerRows(root, run);
  const done = rows.filter((r) => r.phase === 'post').map((r) => ({ tool: r.tool, howMuch: r.action, toWhom: r.target, outcome: r.outcome, allowedBy: r.preAuthorisation?.by, decision: r.preAuthorisation?.decision }));
  const ended = new Set(rows.filter((r) => r.phase === 'post').map((r) => r.toolUseId));
  const notKnown = rows.filter((r) => r.phase === 'pre' && !ended.has(r.toolUseId)).map((r) => ({ tool: r.tool, howMuch: r.action, toWhom: r.target, outcome: 'let through, and how it ended is not known' }));
  const waits = heldRows(root).rows.filter((r) => r.run === run).map(({ id, class: cls, shown, why }) => ({ id, class: cls, shown, why }));
  const tokens = tokensOf(session.usage);
  const regulated = awaiting(root, files ?? [], record.sheet);
  const state = record.stopped ? 'stopped' : exit === 0 ? 'ended' : exit === null ? 'stopped' : 'failed';
  const summary = {
    schema: 'unattended-wrap-up.v1', run, state, ...(record.stopped ? { stopped: record.stopped } : {}), exit, startedAt: record.startedAt, endedAt,
    // What a run that did not end by itself left may be half done.
    quarantine: state === 'ended' ? [] : files,
    files, actions: [...done, ...notKnown], waits, awaitingProfessional: regulated,
    tokens, tokenBudget: record.sheet.tokenBudget, overBudget: tokens === null ? null : tokens > record.sheet.tokenBudget,
  };
  updateRun(root, { ...record, endedAt });
  removeSigns(root, run);
  safeMkdir(root, sheetFolder(root, name));
  safeWrite(root, path.join(sheetFolder(root, name), `wrap-up-${n}.json`), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}
