/**
 * What a run of Node's test runner proves about the files it was given. Node standard library only.
 *
 *   proofOf(files, { status, results, summaries }) -> { ran, skipped, failed, empty, cut, code }
 *
 * `results` and `summaries` are the events of box-reporter.mjs, `status` the exit code of the runner.
 * `code` is 0 only on positive proof, 1 when a test failed, 2 for everything else. Several of the rules
 * see the same fault on the versions of Node tried so far. Each one stands by itself all the same: what
 * the runner writes when a file goes wrong has changed before.
 */
import fs from 'node:fs';
import path from 'node:path';

/** One spelling for one file: links resolved, and no capitals where the system ignores them. */
function sameName(file) {
  const real = fs.existsSync(file) ? fs.realpathSync.native(file) : path.resolve(file);
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

/** Node reports a file with no test as one passed test that has the name of the file. */
const isFileItself = (e) => e.top && !e.suite && path.basename(e.name) === path.basename(e.file ?? e.name) && /\.[cm]?js$/.test(e.name);

export function proofOf(files, { status, results, summaries }) {
  // A skipped suite counts as one skipped: the runner does not say how many tests it held.
  const skipped = results.filter((e) => e.skipped).length;
  const failed = results.filter((e) => e.failed && !e.suite).length;
  const ran = results.filter((e) => !e.suite && !e.skipped && !isFileItself(e));
  const inFile = (list, f) => list.filter((e) => e.file && sameName(e.file) === sameName(f));
  const empty = files.filter((f) => !inFile([...ran, ...results.filter((e) => e.failed)], f).length);
  // Anything but one good summary for each file, and one for the whole run, is no proof.
  const good = (list) => list.length === 1 && list[0].success === true;
  const cut = files.filter((f) => !good(inFile(summaries, f)));
  const agrees = files.every((f) => inFile(summaries, f)[0]?.passed === inFile(ran, f).length);
  const finished = status === 0 && good(summaries.filter((s) => s.file === null)) && agrees;
  // A suite that failed too: Node 22 still writes that all went well when its body or a hook of it throws.
  const holds = finished && !results.some((e) => e.failed) && !skipped && !empty.length && !cut.length;
  return { ran: ran.length, skipped, failed, empty, cut, code: failed ? 1 : holds ? 0 : 2 };
}
