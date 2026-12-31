/**
 * A test run whose exit code a pipe or a later command hides (ROADMAP M94, reviews of 2026-12-24).
 * `npm test 2>&1 | tail -20` is how agents run tests: refusing it refused honest work. The
 * runner's own summary, printed after the last test, says what the exit code would have said.
 *
 * A complete summary is credited only when no other command of the line can have printed it: each is
 * one that prints none, or one that prints at most so many lines (`node check.mjs 2>&1 | tail -2`),
 * and the summary lies past them. What is not known may have printed it. It is not credited when an earlier one is red, when
 * the exit code of the line is not 0, or when a line the runner is not known to print follows it.
 * An exit code the line prints itself (`echo "rc=$?"`) outranks the summary. What is not credited is
 * not a failure either: lib/gate-decision.mjs says what the gate does with a run it cannot read.
 * Pure functions. Node standard library only.
 */
import { loadStacks } from './stack-data.mjs';
import { outputVerdict, summaryIn, summaries } from './run-output.mjs';
import { INTERPRETERS } from './shell-edits.mjs';
import { SUBST } from './switchboard-write.mjs';

/** These keep the end of the output; the others may drop the line that counts the failures. */
const KEEPS_END = new Set(['tail', 'tee', 'cat']);
const FILTERS = new Set([...KEEPS_END, 'head', 'grep', 'egrep', 'rg']);
/** Commands that print what a file, another machine or another process holds. */
const READERS = new Set([...FILTERS, 'tac', 'nl', 'less', 'more', 'bat', 'sed', 'awk', 'gawk', 'fgrep', 'cut', 'sort', 'uniq', 'column', 'fold', 'paste', 'select-string']);
/** Commands that print nothing, or facts of their own: no line of theirs is a runner's summary. Any other one may print one. */
const QUIET = new Set(['', 'cd', 'pwd', 'ls', 'wc', 'date', 'sleep', 'true', 'false', ':', 'test', '[', 'set', 'export', 'unset', 'read', 'wait', 'kill', 'mkdir', 'rmdir', 'rm', 'cp', 'mv', 'ln', 'touch', 'chmod', 'which', 'basename', 'dirname', 'stat', 'du', 'df', 'uname', 'whoami', 'id', 'seq', 'umask', 'exit', 'ps', 'pgrep', 'shasum', 'md5', 'cmp']);
const QUIET_GIT = new Set(['status', 'add', 'rev-parse', 'branch', 'worktree', 'diff', 'merge-base', 'fetch', 'ls-files', 'rev-list', 'config', 'remote', 'tag', 'switch', 'checkout']);
const MATCHERS = new Set(['grep', 'egrep', 'fgrep', 'rg']);
const ECHOES = new Set(['echo', 'printf', 'write-output', 'write-host']);
const PRINT_CALL = /\b(?:print|puts|echo|console\.\w+|process\.stdout\.write|sys\.stdout\.write)\b/;
/** A call that prints a text written there, whole. */
const PRINTS_TEXT = /\b(?:print|puts|echo|console\.\w+|process\.stdout\.write|sys\.stdout\.write)\b[ \t(]{0,4}(?:'[^'\n]{0,400}'|"[^"\n]{0,400}")[ \t]{0,4}(?=[);\n]|$)/g;
const READS = /\bopen\s*\(|\b(?:read|load|fetch|request|import)\w*\s*\(|\bstdin\b/;
const RUNS_OTHERS = /\b(?:subprocess|child_process|os\.(?:system|popen)|execSync|spawnSync)\b|\b(?:exec|eval)\s*\(/;

/** Can an interpreter script print a summary: a text that is one, what it read, or what a process says? */
function scriptPrints(script, data) {
  const text = String(script ?? '').slice(0, 20000);
  if (RUNS_OTHERS.test(text)) return true;
  if (summaryIn(text.replace(/\\n/g, '\n').replace(/['"`(]/g, '\n'), data)) return true;
  return PRINT_CALL.test(text.replace(PRINTS_TEXT, '')) && READS.test(text); // what it prints may be what it read
}

/** Can an echoed word hold a summary? A variable can hold anything, except the exit codes the shell keeps itself or the line saved. */
function echoPrints(seg, codes, data) {
  const text = seg.args.join(' ').replace(/\$\?|\$\{?(?:PIPESTATUS|pipestatus)(?:\[[\w@]{1,4}\])?\}?/g, '');
  const names = [...text.matchAll(/\$\{?([A-Za-z_]\w*)?/g)].map((m) => m[1]);
  return text.includes(SUBST) || names.some((n) => !codes.has(n)) || summaryIn(text.replace(/\\n/g, '\n'), data);
}

/**
 * Can this command, which is not the test run, print a summary? Yes, unless it is known that it cannot.
 * @param {{name, args, operands}} seg
 * @param {{first: boolean, script: string|null, codes: Set<string>, data}} at `first`: nothing pipes into
 *   it, so what it prints is not what a command before it printed; `script`: the here-document it reads
 */
export function canPrint(seg, { first, script = null, codes = new Set(), data = loadStacks() }) {
  // `grep -n`, `-c`, `-l`: every line starts with a number or a name, so none is a line of a summary.
  if (MATCHERS.has(seg.name) && seg.args.some((a) => /^-[A-Za-z]*[nclLqH]/.test(a))) return false;
  if (READERS.has(seg.name)) return first || script !== null;
  if (ECHOES.has(seg.name)) return echoPrints(seg, codes, data);
  if (seg.name === 'git') return seg.args.some((a) => /^--(?:format|pretty)/.test(a)) || !(QUIET_GIT.has(seg.operands[0]) || (seg.operands[0] === 'log' && seg.args.includes('--oneline')));
  if (INTERPRETERS.has(seg.name)) {
    if (script !== null) return scriptPrints(script, data);
    const inline = seg.args.findIndex((a) => /^-[A-Za-z]*[cep]$|^--(?:eval|print)$/i.test(a));
    if (inline >= 0) return /p/.test(seg.args[inline].slice(1, 3)) || scriptPrints(seg.args[inline + 1], data);
    return !(seg.args.length === 1 && /^(?:--version|-V)$/.test(seg.args[0]));
  }
  return !QUIET.has(String(seg.raw ?? seg.name).replace(/^(?:\/usr)?\/bin\//, '')); // `./ls` is not `ls`
}

/* ------------------------------------------------------------------ what the line prints itself */

const CODE_WORD = /\$\?|\$\{?(?:PIPESTATUS|pipestatus)\[(?:\d|@|\*)\]\}?|\$\{?[A-Za-z_]\w*\}?|\$\{[^}\s]{1,80}\}|\$/g;

/**
 * The lines an `echo` prints, as a pattern, with a group where it prints the exit code of the run.
 * @param {string[]} args the words of the echo
 * @param {(word: string) => string|null} codeAt the pattern of the group for a word that holds that code; null for any other
 */
export function echoed(args, codeAt) {
  const text = args.filter((a, i) => !(i === 0 && /^-[neE]+$/.test(a))).join(' ').slice(0, 400);
  let from = 0;
  let out = '';
  let code = false;
  const literal = (t) => t.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
  for (const m of text.matchAll(CODE_WORD)) {
    const group = codeAt(m[0]);
    code = code || group !== null;
    out += literal(text.slice(from, m.index)) + (group ?? '[^\\n]{0,200}');
    from = m.index + m[0].length;
  }
  return { line: `^${out}${literal(text.slice(from))}$`, code };
}

/**
 * The exit code of the run, where the line printed it.
 * @returns {number|'unclear'|null} null: it is not in the output; 'unclear': two answers are
 */
export function printedCode(patterns, output) {
  const text = String(output ?? '').slice(-64 * 1024);
  const found = new Set((patterns ?? []).flatMap((p) => [...text.matchAll(new RegExp(p, 'gm'))].map((m) => Number(m[1]))));
  return found.size > 1 ? 'unclear' : found.size ? [...found][0] : null;
}

/** Commands that print nothing when they go well, and those that print one line. */
const SILENT = new Set(['', 'cd', 'set', 'export', 'true', ':', 'sleep']);
const ONE_LINE = new Set(['wc', 'date', 'pwd']);
/** Does what a command says on its error stream go where its output goes, or to a file? */
const holdsErrors = (ws) => ws.some((w) => /^(?:2>|&>|>&)/.test(w));

/** The most lines `tail -5` or `head -n 5` lets through; Infinity when it does not say. */
function keptLines(seg) {
  if (seg.args.some((a) => /^(?:-[fF]|--follow|-c|--bytes|\+|-n\+)/.test(a))) return Infinity;
  const at = seg.args.findIndex((a) => a === '-n' || a === '--lines');
  const n = at >= 0 ? seg.args[at + 1] : /^(?:-n?|--lines=)(\d{1,6})$/.exec(seg.args.find((a) => /^(?:-n?|--lines=)\d/.test(a)) ?? '-10')?.[1];
  return /^\d{1,6}$/.test(n ?? '') ? Number(n) : Infinity;
}

/**
 * The most lines a pipeline can print; Infinity when that is not known. The error stream counts for a
 * command that can print a summary; one that cannot is taken to go well.
 * @param {number[]} own its segments
 * @param {{segs: Array, words: string[][], toFile: (k: number) => boolean, inner: (k: number) => number|undefined, prints: Function, codes: Set<string>, data}} line
 */
export function mostLines(own, { segs, words, toFile, inner, prints, codes, data }) {
  const last = own.at(-1);
  const { name, args } = segs[last];
  if (own.length === 1) {
    if (inner(last) !== undefined) return inner(last);
    if (toFile(last)) return holdsErrors(words[last]) ? 0 : Infinity;
    if (SILENT.has(name)) return 0;
    if (ONE_LINE.has(name)) return 1;
    if (name === 'tail' || name === 'head') return keptLines(segs[last]);
    return name === 'echo' && !echoPrints(segs[last], codes, data) ? 1 + (args.join(' ').match(/\\n/g) ?? []).length : Infinity;
  }
  if (!own.slice(0, -1).every((k, i) => holdsErrors(words[k]) || !prints(k, i === 0))) return Infinity;
  if (name === 'tail' || name === 'head') return keptLines(segs[last]);
  return name === 'wc' || (MATCHERS.has(name) && args.some((a) => /^-[A-Za-z]*[cq]/.test(a))) ? 1 : Infinity;
}

/**
 * @param {Array<{pipelines: Array<{segs: number[]}>}>} lists the line as shell-run.mjs reads it
 * @param {Array<{name: string, args: string[]}>} segs
 * @param {number} at the segment of the test run
 * @param {(k: number, first: boolean) => boolean} prints can the command at `k` print a summary?
 * @param {(own: number[]) => number} most the most lines a pipeline can print
 * @param {string|null} log the file the run writes its output to; null when it prints it
 * @param {Map<string, number>} logs the files other commands of the line wrote their output to, and which command
 * @returns {{shown: 'end'|'part', before: number, after: number}|null} how much of the run's output the line
 *   shows, and how many lines at each end of the output may hold a summary of another command; null when the
 *   run's own part cannot be told apart
 */
export function shownOutput(lists, segs, at, prints, most, log = null, logs = new Map()) {
  let shown = null;
  const sides = { before: { lines: 0, other: false }, after: { lines: 0, other: false } };
  const keep = (names) => (names.every((n) => KEEPS_END.has(n)) ? 'end' : 'part');
  for (const list of lists) {
    if (list.end === '&') return null;
    for (const { segs: own } of list.pipelines) {
      const names = own.map((k) => segs[k].name);
      const from = own.indexOf(at);
      if (from >= 0) {
        const after = names.slice(from + 1);
        if (!after.every((n) => FILTERS.has(n)) || own.slice(0, from).some((k, i) => prints(k, i === 0))) return null;
        if (log === null) shown = keep(after);
        continue;
      }
      // `npm test > t.log 2>&1; tail -20 t.log`: what the reader prints is this run's own output.
      const file = names.every((n) => FILTERS.has(n)) ? readFile(segs[own[0]]) : null;
      if (log !== null && shown === null && own[0] > at && file === log) { shown = keep(names); continue; }
      const side = shown === null ? sides.before : sides.after;
      side.lines += most(own);
      // The log of another command of the line holds what that command would have printed.
      const writer = file === null ? undefined : logs.get(file);
      const readsLog = writer !== undefined && writer !== at && writer < own[0];
      side.other = side.other || (readsLog ? prints(writer, true, true) : own.some((k, i) => prints(k, i === 0)));
    }
  }
  const share = ({ lines, other }) => (other ? lines : 0);
  const [before, after] = [share(sides.before), share(sides.after)];
  return shown !== null && before + after < Infinity ? { shown, before, after } : null;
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

/** Is every line after the last summary one that a runner prints there, npm says to everyone, or the line itself echoed? */
function endsThere(text, from, echoes, data) {
  const known = [...Object.values(data.runnerPatterns).map((p) => p.after).filter(Boolean).map((re) => new RegExp(re.source)), /^npm notice\b/, ...echoes.map((e) => new RegExp(e))];
  return text.slice(from).split('\n').slice(1).every((l) => l.trim() === '' || known.some((re) => re.test(l)));
}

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
 * @returns {{tests: object|null, verdict: 'passed'|'failed'|null, seen: boolean, empty?: string}} null: nothing
 *   either way; seen: a summary was printed, so tests ran; empty: why it is known that no test did
 */
export function hiddenVerdict(part, output, exitCode, data = loadStacks()) {
  const text = String(output ?? '').slice(-64 * 1024);
  const whole = outputVerdict({ ...part, ownOutput: true }, text, data);
  const nothing = { tests: null, verdict: null, seen: Boolean(whole.counts) || whole.positive === true };
  // What speaks against a pass is read everywhere; what speaks for it only where nothing else can have printed it.
  const { before = 0, after = 0 } = part.beside ?? {};
  const lines = text.split('\n');
  const mine = before + after > 0 ? lines.slice(before, Math.max(before, lines.length - after)).join('\n') : text;
  const { tests, counts, positive, problem } = mine === text ? whole : outputVerdict({ ...part, ownOutput: true }, mine, data);
  if (whole.counts?.failed > 0) return before + after > 0 ? nothing : { tests, verdict: 'failed', seen: true };
  // Its own summary, shown in full, counts no test: that it hides its exit code changes nothing about it.
  if (exitCode === 0 && whole.empty && problem && !TROUBLE.test(text) && (counts?.failedShown || !counts)) return { ...nothing, empty: problem };
  if (exitCode !== 0 || whole.problem || problem || !positive || TROUBLE.test(text)) return nothing;
  if (part.shown === 'part' && counts?.failedShown !== true) return nothing;
  // The last summary is not the whole result: an earlier one was red, or something came after it.
  if (summaries(text, data).some((s) => s.failed > 0) || !endsThere(mine, summaries(mine, data).at(-1)?.end ?? mine.length, part.echoes ?? [], data)) return nothing;
  return { tests, verdict: 'passed', seen: true };
}
