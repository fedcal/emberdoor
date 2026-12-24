/**
 * A test run whose exit code a pipe or a later command hides (ROADMAP M94, reviews of 2026-12-24).
 * `npm test 2>&1 | tail -20` is how agents run tests: refusing it refused honest work. The
 * runner's own summary, printed after the last test, says what the exit code would have said.
 *
 * A complete summary is credited unless something else on the line can print one: a command that
 * reads a file, a text that is a summary, a script that prints what it read, a second test run, a
 * filter that rewrites. It is not credited when anything after it, or the exit code of the line,
 * shows a failure. What is not credited is not a failure either: lib/gate-decision.mjs says what
 * the gate does with a run it cannot read. Pure functions. Node standard library only.
 */
import { loadStacks } from './stack-data.mjs';
import { outputVerdict, summaryIn, summaries } from './run-output.mjs';
import { INTERPRETERS } from './shell-edits.mjs';
import { SUBST } from './switchboard-write.mjs';

/** These keep the end of the output; the others may drop the line that counts the failures. */
const KEEPS_END = new Set(['tail', 'tee', 'cat']);
const FILTERS = new Set([...KEEPS_END, 'head', 'grep', 'egrep', 'rg']);
/** Commands that print what a file, another machine or another process holds. */
const READERS = new Set([...FILTERS, 'tac', 'nl', 'less', 'more', 'bat', 'sed', 'awk', 'gawk', 'fgrep', 'ag', 'ack', 'jq', 'cut', 'sort', 'uniq', 'strings', 'column', 'fold', 'paste', 'get-content', 'gc', 'select-string', 'type']);
const MATCHERS = new Set(['grep', 'egrep', 'fgrep', 'rg']);
const FETCHERS = new Set(['xargs', 'curl', 'wget', 'gh', 'docker', 'kubectl', 'ssh', 'find']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'pwsh', 'powershell']);
const ECHOES = new Set(['echo', 'printf', 'write-output', 'write-host']);
const PRINT_CALL = /\b(?:print|puts|echo|console\.\w+|process\.stdout\.write|sys\.stdout\.write)\b\s*\(?([^\n]{0,400})/g;
const READ_INTO = /\b([A-Za-z_]\w{0,80})\s*=[^\n=][^\n]{0,400}?(?:\bopen\s*\(|\bread\w*\s*\()/g;
const RUNS_OTHERS = /\b(?:subprocess|child_process|os\.(?:system|popen)|execSync|spawnSync)\b|\b(?:exec|eval)\s*\(/;

/** Can an interpreter script print a summary: a text that is one, what it read from a file, or what a process says? */
export function scriptPrints(script, data = loadStacks()) {
  const text = String(script ?? '').slice(0, 20000);
  if (RUNS_OTHERS.test(text)) return true;
  if (text.search(PRINT_CALL) < 0) return false; // it edits, and says nothing
  if (summaryIn(text.replace(/\\n/g, '\n').replace(/['"`(]/g, '\n'), data)) return true;
  const held = new Set([...text.matchAll(READ_INTO)].map((m) => m[1]));
  for (const m of text.matchAll(PRINT_CALL)) {
    if (/\bread\w*\s*\(|\bopen\s*\(/.test(m[1]) || (m[1].match(/[A-Za-z_]\w*/g) ?? []).some((w) => held.has(w))) return true;
  }
  return false;
}

/** Can an echoed word hold a summary? A variable can hold anything, except the exit codes the shell keeps itself or the line saved. */
function echoPrints(seg, codes, data) {
  const text = seg.args.join(' ').replace(/\$\?|\$\{?(?:PIPESTATUS|pipestatus)(?:\[[\w@]{1,4}\])?\}?/g, '');
  const names = [...text.matchAll(/\$\{?([A-Za-z_]\w*)?/g)].map((m) => m[1]);
  return text.includes(SUBST) || names.some((n) => !codes.has(n)) || summaryIn(text.replace(/\\n/g, '\n'), data);
}

/**
 * Can this command, which is not the test run, print a summary?
 * @param {{name, args, operands}} seg
 * @param {{first: boolean, script: string|null, outside: Function, codes: Set<string>, data}} at `first`: nothing pipes into
 *   it, so what it prints is not what a command before it printed; `script`: the here-document it reads
 */
export function canPrint(seg, { first, script = null, outside = () => false, codes = new Set(), data = loadStacks() }) {
  if (FETCHERS.has(seg.name)) return true;
  // `grep -n`, `-c`, `-l`: every line starts with a number or a name, so none is a line of a summary.
  if (MATCHERS.has(seg.name) && seg.args.some((a) => /^-[A-Za-z]*[nclLqH]/.test(a))) return false;
  if (READERS.has(seg.name)) return first || script !== null;
  if (ECHOES.has(seg.name)) return echoPrints(seg, codes, data);
  if (seg.name === 'git') return ['show', 'cat-file'].includes(seg.operands[0]);
  if (SHELLS.has(seg.name) || INTERPRETERS.has(seg.name)) {
    if (script !== null) return SHELLS.has(seg.name) || scriptPrints(script, data);
    const inline = seg.args.findIndex((a) => /^-[A-Za-z]*[cep]$|^--(?:eval|print|command)$/i.test(a));
    if (inline >= 0) return SHELLS.has(seg.name) || /p/.test(seg.args[inline].slice(1, 3)) || scriptPrints(seg.args[inline + 1], data);
    if (seg.args.length === 1 && /^(?:--version|-V)$/.test(seg.args[0])) return false;
    return !seg.operands.length || outside(seg.operands[0]); // a script of the project is the project's word; one from elsewhere is not
  }
  return outside(seg.raw ?? seg.name);
}

/**
 * @param {Array<{pipelines: Array<{segs: number[]}>}>} lists the line as shell-run.mjs reads it
 * @param {Array<{name: string, args: string[]}>} segs
 * @param {number} at the segment of the test run
 * @param {(k: number, first: boolean) => boolean} prints can the command at `k` print a summary?
 * @param {string|null} log the file the run writes its output to; null when it prints it
 * @param {Map<string, number>} logs the files other commands of the line wrote their output to, and which command
 * @returns {'end'|'part'|null} how much of its output the line shows; null when it cannot be told apart
 */
export function shownOutput(lists, segs, at, prints, log = null, logs = new Map()) {
  let shown = null;
  const keep = (names) => (names.every((n) => KEEPS_END.has(n)) ? 'end' : 'part');
  for (const list of lists) {
    if (list.end === '&') return null;
    for (const { segs: own } of list.pipelines) {
      const from = own.indexOf(at);
      if (from >= 0) {
        const after = own.slice(from + 1).map((k) => segs[k].name);
        if (!after.every((n) => FILTERS.has(n)) || own.slice(0, from).some((k, i) => prints(k, i === 0))) return null;
        if (log === null) shown = keep(after);
        continue;
      }
      // `npm test > t.log 2>&1; tail -20 t.log`: what the reader prints is this run's own output.
      const names = own.map((k) => segs[k].name);
      const file = names.every((n) => FILTERS.has(n)) ? readFile(segs[own[0]]) : null;
      if (log !== null && own[0] > at && file === log) { shown = keep(names); continue; }
      // The log of another command of the line holds what that command would have printed.
      const writer = file === null ? undefined : logs.get(file);
      if (writer !== undefined && writer !== at && writer < own[0]) { if (prints(writer, true, true)) return null; continue; }
      if (own.some((k, i) => prints(k, i === 0))) return null;
    }
  }
  return shown;
}

/** The one file a reader names; null when there are several or none. The pattern of a grep is not a file. */
function readFile(seg) {
  const named = seg.operands.filter((o) => !/^[-+]?\d+$/.test(o));
  const files = MATCHERS.has(seg.name) && !seg.args.includes('-e') ? named.slice(1) : named;
  return files.length === 1 ? files[0] : null;
}

/** Lines by which a runner, npm or make says that something failed beside the counts. */
const TROUBLE = /^(?:(?:#|ℹ) cancelled [1-9]|Test Suites:[^\n]{0,80}\b[1-9]\d* failed|[ \t]*Test Files[ \t][^\n]{0,80}\b[1-9]\d* failed|[ \t]*Errors[ \t]+[1-9]|(?:=+ )?[^\n]{0,120}\b[1-9]\d* errors?\b[^\n]{0,80} in [\d.]+s|npm (?:ERR!|error)|FAIL\b|error:|make(?:\[\d+\])?: \*\*\*|[^\n]{0,20}BUILD FAIL|[^\n]{0,20}ELIFECYCLE|Jest: [^\n]{0,80}threshold|ERROR: Coverage)/m;
/** After a green summary the bar is lower: any line that speaks of an error or a failure, unless it counts none. */
const NONE = /\b(?:0|no|zero|without) (?:errors?|fail\w*|problems?|warnings?)|\b(?:errors?|fail\w*)\s{0,3}[:=]?\s{0,3}0\b/gi;
const SPEAKS_OF_FAILURE = /(?:^|[\s([:])(?:errors?|fail(?:ed|ure|ures|s)?|fatal|ERR!)(?=$|[\s:,!)\]])|[✖✗×]/im;

/** Does what follows the last summary say that a later step failed? */
const failsAfter = (text, from) => SPEAKS_OF_FAILURE.test(text.slice(from).replace(NONE, ''));

/**
 * Does the output, or the exit code of the whole line, show a failure of anything?
 * @param {boolean} alone  nothing after the run on its line prints, so what follows its summary is its own
 */
export function showsFailure(output, exitCode, alone, data = loadStacks()) {
  const text = String(output ?? '').slice(-64 * 1024);
  const all = alone ? summaries(text, data) : [];
  if (all.some((s) => s.failed > 0) || (all.length && failsAfter(text, all.at(-1).end))) return true;
  return (Number.isInteger(exitCode) && exitCode !== 0) || TROUBLE.test(text) || (summaries(text, data).findLast((s) => s.failed !== null)?.failed ?? 0) > 0;
}

/**
 * What the output proves without an exit code.
 * @param {number|null} exitCode the exit code of the whole line
 * @returns {{tests: object|null, verdict: 'passed'|'failed'|null, seen: boolean}} null: nothing
 *   either way; seen: a summary was printed, so tests ran
 */
export function hiddenVerdict(part, output, exitCode, data = loadStacks()) {
  const text = String(output ?? '').slice(-64 * 1024);
  const { tests, counts, positive, problem } = outputVerdict({ ...part, ownOutput: true }, text, data);
  const nothing = { tests: null, verdict: null, seen: Boolean(counts) || positive === true };
  if (counts?.failed > 0) return { tests, verdict: 'failed', seen: true };
  if (exitCode !== 0 || problem || !positive || TROUBLE.test(text)) return nothing;
  if (part.shown === 'part' && counts?.failedShown !== true) return nothing;
  // The last summary is not the whole result: an earlier one was red, or a later step failed.
  const all = summaries(text, data);
  if (all.some((s) => s.failed > 0) || failsAfter(text, all.at(-1)?.end ?? text.length)) return nothing;
  return { tests, verdict: 'passed', seen: true };
}
