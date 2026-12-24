/**
 * What a test run can say (ROADMAP M94, after the third review): which edits it reaches, and whether
 * its output shows a test at all.
 *
 * A file belongs to the stacks that list its extension in data/stacks.json, and a test command to the
 * stacks that recognise its tool. `npm test` says nothing of `api/x.py`. A tool of no one language
 * (make, bazel) and a command the project declares under `verify.profiles` may test everything; a
 * file no stack lists (`schema.sql`) is not judged. Pure functions. Node standard library only.
 */
import { loadStacks } from './stack-data.mjs';
import { unwrap } from './shell-classify.mjs';
import { summaryIn } from './run-output.mjs';

/** Tools that run a script of the project: their exit code is the script's, whatever it does. */
const RUNS_SCRIPTS = new Set(['npm', 'pnpm', 'yarn', 'make', 'just', 'task', 'composer']);

/** The program that runs the tests, without what wraps it (`npx jest` is `jest`), and its first word. */
function toolOf(command, data) {
  const words = String(command).split(/\s+/);
  const [name, args] = unwrap(words[0].split('/').at(-1), words.slice(1), data);
  return { tool: name, first: args.find((a) => !a.startsWith('-')) ?? '' };
}

/** The file extensions a test command speaks for; null when they may be all. */
function extensionsOf(command, data) {
  const { tool } = toolOf(command, data);
  const ids = new Set(data.patterns.filter((p) => p.kind === 'test' && p.name === tool).map((p) => p.stack));
  const stacks = data.stacks.filter((s) => ids.has(s.id));
  if (!stacks.length || stacks.some((s) => !Array.isArray(s.extensions))) return null;
  return new Set(stacks.flatMap((s) => s.extensions));
}

/** Can this run have tested this file: its directory holds the file, and its stack knows the file's language? */
export function reaches(run, edit, data = loadStacks()) {
  if (run.dir && run.dir !== run.checkout && typeof edit.rel === 'string' && !edit.rel.startsWith(`${run.dir}/`)) return false;
  const ext = /\.([A-Za-z0-9]{1,8})$/.exec(String(edit.rel ?? edit.file ?? ''))?.[1]?.toLowerCase();
  if (run.kind !== 'test' || run.declared || !ext || !data.stacks.some((s) => s.extensions?.includes(ext))) return true;
  const known = extensionsOf(run.command, data);
  return known === null || known.has(ext);
}

const FAILURES = /\b[1-9]\d{0,8} (?:tests? )?(?:failed|failing|failures?|errors?)\b/i;
/** Does the output count a failure, in the words of a runner nobody knows? */
export const speaksOfFailure = (output) => FAILURES.test(String(output ?? ''));

/**
 * Does an exit code of 0 come with no sign of a test? A script of the project must show one, because
 * nobody read what the script does; a runner named on the line need only have printed something.
 * @param {{command: string, ownOutput: boolean, shown: string|null}} run
 * @param {string} output  what the call printed
 * @param {{positive: boolean, unseen: boolean}} known  positive: a known summary shows tests that passed
 */
export function showsNoTest({ command, ownOutput, shown }, output, { positive = false, unseen = false } = {}, data = loadStacks()) {
  if (positive) return false;
  const text = String(output ?? '');
  const { tool, first } = toolOf(command, data);
  const script = RUNS_SCRIPTS.has(tool) || ((tool === 'bun' || tool === 'deno') && first !== 'test');
  if (!script) return ownOutput && !unseen && (text.trim() === '' || /^\s*\(\w+ completed with no output\)\s*$/.test(text));
  if (!ownOutput && !shown) return true; // the output went elsewhere, and nothing printed it
  if (!ownOutput && summaryIn(text, data)) return false;
  return !data.testsRan_.some((re) => re.test(text)) || speaksOfFailure(text);
}
