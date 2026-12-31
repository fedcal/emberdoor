/**
 * What the disciplines say before a write (ROADMAP M93, D63): a source change with no approved design, and one more fix after
 * several that failed. Each is said once in a session, to the model, and the write goes on. Called by hooks/guard-write.mjs.
 *
 * It sees the Write and Edit tools, not a file written by a shell command. A failed fix is read from the turn at hand: a
 * test run failed, source was edited, and the next run failed on the same tests. It is also read from an open `debug.v1`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { recordMetric } from './emberdoor.mjs';
import { approvedDesign, blackboardRecords } from './design-approval.mjs';
import { tellOncePerSession } from './preflight.mjs';
import { ledgerFile, ledgerKey } from './read-ledger.mjs';
import { passed, failed, isWhole } from './run-verdict.mjs';
import { readPlain, safeAppend } from './safe-write.mjs';
import { isSourceFile } from './test-order.mjs';

const TALLY = 'source-edits.txt';
const TAIL = 256 * 1024;
const linesOf = (text) => (typeof text === 'string' && text !== '' ? text.replace(/\n$/, '').split('\n').length : 0);

/** Lines an Edit, a batch of edits or a Write touches: the longer of the old text and the new. */
export function linesTouched(input) {
  if (Array.isArray(input?.edits)) return input.edits.reduce((n, e) => n + Math.max(linesOf(e?.old_string), linesOf(e?.new_string)), 0);
  return Math.max(linesOf(input?.old_string), linesOf(input?.new_string ?? input?.content));
}

/** Adds this write to the session's tally and returns `{ files, lines }` so far. Null without a session. */
export function tally(root, sessionId, file, lines) {
  const ledger = ledgerFile(root, sessionId);
  if (!ledger) return null;
  const at = path.join(path.dirname(ledger), TALLY);
  try { safeAppend(root, at, `${ledgerKey(file, root)} ${lines}\n`); } catch { return null; }
  const rows = readPlain(at).split('\n').filter(Boolean).map((l) => l.split(' '));
  return { files: new Set(rows.map(([key]) => key)).size, lines: rows.reduce((n, [, l]) => n + (Number(l) || 0), 0) };
}

/** `solo`, the scale of a project that names none, lets a small change go without a design (D64). */
const isSmall = (sofar, scale, small) => (scale ?? 'solo') === 'solo' && sofar.files <= small.files && sofar.lines <= small.lines;

const sameFailure = (a, b) => !a.failed?.length || !b.failed?.length || a.failed.some((id) => b.failed.includes(id));

/** How many fixes in a row left the same tests failing, at the end of these events. */
export function failedFixes(events) {
  let count = 0;
  let last = null;
  let edited = false;
  for (const e of events) {
    if (e.type === 'edit' && isSourceFile(e.file)) edited = true;
    if (e.type !== 'run' || e.kind !== 'test') continue;
    if (failed(e)) {
      if (last && edited) count = sameFailure(last, e) ? count + 1 : 0;
      last = e;
      edited = false;
    } else if (passed(e) && (isWhole(e) || (last && e.command === last.command))) { count = 0; last = null; edited = false; }
  }
  return count;
}

/** The end of the transcript as text, or '' when it cannot be read. */
function tailOf(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const { size } = fs.fstatSync(fd);
    const buffer = Buffer.alloc(Math.min(size, TAIL));
    return buffer.toString('utf8', 0, fs.readSync(fd, buffer, 0, buffer.length, size - buffer.length));
  } catch { return ''; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

/**
 * The failed fixes of this turn. Reading a turn takes ten times as long as looking for a word, and this runs before every
 * write of source: the code that reads it is loaded only when the end of the transcript holds enough commands that ended in an
 * error. A failure hidden by a pipe (`npm test | tail`) is therefore not counted.
 */
async function failedInTurn(root, input, limit) {
  if (typeof input.transcript_path !== 'string') return 0;
  const text = tailOf(input.transcript_path);
  const signs = text.match(/"is_error":\s*true/g)?.length ?? 0;
  if (signs <= limit) return 0;
  try {
    const [{ loadStacks }, { readTail, turnEvents }] = await Promise.all([import('./stacks.mjs'), import('./transcript.mjs')]);
    const { lines } = readTail(input.transcript_path, { maxBytes: TAIL });
    return failedFixes(turnEvents(lines, { data: loadStacks(), root, cwd: input.cwd }).events);
  } catch { return 0; }
}

/** The newest debugging record still open: `{ file, failed, hypotheses }`, or null. */
function openDebug(root) {
  for (const { file, doc } of blackboardRecords(root, 'debug.v1')) {
    if (!['investigating', 'root-caused'].includes(doc.status)) continue;
    const tries = Array.isArray(doc.fixAttempts) ? doc.fixAttempts : [];
    const good = tries.findLastIndex((t) => t?.outcome === 'passed');
    return { file, failed: tries.slice(good + 1).filter((t) => t?.outcome === 'failed').length, hypotheses: Array.isArray(doc.hypotheses) ? doc.hypotheses.length : 0 };
  }
  return null;
}

/** The advice for one write that is about to go on, as a list of sentences. Never throws: advice must not stop a write. */
export async function disciplineAdvice({ root, set, scale, input, ti, file, rel }) {
  try {
    if (!isSourceFile(rel)) return [];
    const out = [];
    const say = (gate, text) => {
      if (!tellOncePerSession(root, input.session_id, text)) return;
      recordMetric(root, { kind: 'gate_warned', gate, file: rel });
      out.push(text);
    };
    const sofar = set.design === 'off' ? null : tally(root, input.session_id, file, linesTouched(ti));
    if (sofar && !isSmall(sofar, scale, set.small) && !approvedDesign(root)) {
      say('design', 'Emberdoor discipline `design`: this session changes source and no approved `design.v1` covers it. The write goes on. Agree on the shape of the change with the user first (`emberdoor-workflow:shape-change` where installed), or tell them why it needs no design.');
    }
    if (set.debug !== 'off') {
      const record = openDebug(root);
      const count = Math.max(record?.failed ?? 0, await failedInTurn(root, input, set.failedFixes));
      if (count >= set.failedFixes) {
        say('debug', `Emberdoor discipline \`debug\`: ${count} fixes in a row failed, and this write looks like number ${count + 1}. The write goes on. Stop guessing: ${record?.hypotheses ? `the record \`${path.basename(path.dirname(record.file))}/${path.basename(record.file)}\` has ${record.hypotheses} hypothes${record.hypotheses === 1 ? 'is' : 'es'}; run the experiment of an open one before you edit again` : 'write a `debug.v1` with at least one hypothesis and the experiment that could prove it wrong'}. Tell the user if the design itself is in doubt.`);
      }
    }
    return out;
  } catch { return []; }
}
