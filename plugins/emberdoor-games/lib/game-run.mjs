// The run and the tests of a Godot project, judged by what was printed and not by the exit code.
import fs from 'node:fs';
import path from 'node:path';
import { runEngine, withTempHome } from './engine.mjs';
import { silentFailures } from './imports.mjs';
import { errorLines, hasMarker, testCounts } from './log.mjs';
import { defect, note, unmeasured } from './report.mjs';
import { changes, snapshot } from './snapshot.mjs';

export const PATTERNS = JSON.parse(fs.readFileSync(new URL('../data/godot.json', import.meta.url), 'utf8'));
const SHOWN = 10;

const listErrors = (report, where, found) => {
  for (const line of found.slice(0, SHOWN)) defect(report, where, line);
  if (found.length > SHOWN) defect(report, where, `${found.length - SHOWN} more distinct error lines`);
};

/** Problems that make a step no result at all, whatever it printed. */
function stopped(report, where, r, seconds) {
  if (r.error) unmeasured(report, where, `the engine could not be started: ${r.error}`);
  else if (r.timedOut) unmeasured(report, where, `not finished after ${seconds} seconds; the process was stopped`);
  else if (r.tooBig) unmeasured(report, where, 'it printed too much to be read; the process was stopped');
  else return false;
  return true;
}

async function checkVersion(report, s, home) {
  const r = await runEngine(s.engine, ['--version'], { home, timeoutMs: s.timeoutSeconds * 1000 });
  if (stopped(report, 'engine version', r, s.timeoutSeconds)) return false;
  const re = new RegExp(PATTERNS.versionLine);
  const m = r.output.split('\n').map((l) => re.exec(l.trim())).find(Boolean);
  const wanted = s.project.major ?? PATTERNS.supportedMajor;
  if (!m) unmeasured(report, 'engine version', 'the engine did not print a version that can be read');
  else if (Number(m[1]) !== wanted || Number(m[1]) !== PATTERNS.supportedMajor) {
    unmeasured(report, 'engine version', `the engine is ${m[1]}.${m[2]}; the project needs ${wanted} and this check reads the messages of Godot ${PATTERNS.supportedMajor}`);
  } else {
    note(report, `engine ${m[1]}.${m[2]}`);
    return true;
  }
  return false;
}

async function checkImport(report, s, home) {
  const r = await runEngine(s.engine, ['--headless', '--path', s.root, '--import'], { home, timeoutMs: s.timeoutSeconds * 1000 });
  if (stopped(report, 'import', r, s.timeoutSeconds)) return false;
  const said = [r.output, ...silentFailures(s.root, r.output)].join('\n');
  listErrors(report, 'import', errorLines(said, PATTERNS.errorLine, s.allowed));
  if (r.signal || r.code !== 0) unmeasured(report, 'import', `the import did not finish (${r.signal ?? `exit ${r.code}`})`);
  return !r.signal && r.code === 0;
}

async function checkRun(report, s, home) {
  const fps = s.fps ? ['--fixed-fps', String(s.fps)] : [];
  const scene = s.scene ? [s.scene] : [];
  const args = ['--headless', '--path', s.root, ...fps, '--quit-after', String(s.frames), ...scene];
  const r = await runEngine(s.engine, args, { home, timeoutMs: s.timeoutSeconds * 1000 });
  listErrors(report, 'run', errorLines(r.output ?? '', PATTERNS.errorLine, s.allowed));
  if (stopped(report, 'run', r, s.timeoutSeconds)) return;
  if (r.signal) defect(report, 'run', `the engine was ended by ${r.signal}`);
  else if (r.code !== 0) defect(report, 'run', `the engine ended with exit ${r.code}`);
  if (!hasMarker(r.output, s.endMarker)) {
    unmeasured(report, 'run', `the end marker "${s.endMarker}" was not printed: nothing shows the game reached it`);
  } else note(report, `the end marker was printed; the run was asked to stop after ${s.frames} frames`);
}

async function checkTests(report, s, home) {
  const { name, dir } = s.tests;
  const runner = PATTERNS.runners[name];
  const args = runner.args.map((a) => a.replace('{dir}', dir));
  const r = await runEngine(s.engine, ['--headless', '--path', s.root, ...args], { home, timeoutMs: s.timeoutSeconds * 1000 });
  listErrors(report, 'tests', errorLines(r.output ?? '', PATTERNS.scriptErrorLine, s.allowed));
  if (stopped(report, 'tests', r, s.timeoutSeconds)) return;
  if (r.signal) return defect(report, 'tests', `the engine was ended by ${r.signal} while ${name} ran the tests`);
  const c = testCounts(r.output, runner);
  if (c.state === 'broken') defect(report, 'tests', `${name} found script errors and did not run the tests`);
  else if (c.state === 'none') unmeasured(report, 'tests', `${name} found no test to run (exit ${r.code}): nothing was tested`);
  // On Windows a crash is no signal: it is a code, and the summary is missing.
  else if (c.state === 'unread' && r.code !== 0) defect(report, 'tests', `the engine ended with exit ${r.code} before ${name} printed a summary`);
  else if (c.state === 'unread') unmeasured(report, 'tests', `no summary of ${name} can be read: nothing shows that tests ran`);
  else {
    note(report, `${name}: ${c.passed} passed, ${c.failed} failed`);
    if (c.errors > 0) defect(report, 'tests', `${name} counted ${c.errors} error(s)`);
    if (c.failed > 0) defect(report, 'tests', `${c.failed} test(s) failed`);
    else if (c.passed === 0) unmeasured(report, 'tests', 'no test passed: every test was skipped or asserts nothing');
    else if (r.code !== 0 && r.code !== runner.warningExit) defect(report, 'tests', `${name} reported no failure but ended with exit ${r.code ?? r.signal}`);
  }
}

/** Runs the steps in order and lists the files of the project the engine changed. */
export async function verifyRun(report, settings) {
  const before = snapshot(settings.root);
  await withTempHome(async (home) => {
    if (!await checkVersion(report, settings, home)) return;
    if (!await checkImport(report, settings, home)) return;
    await checkRun(report, settings, home);
    if (settings.tests) await checkTests(report, settings, home);
    else if (settings.runOnly) note(report, 'TESTS: not asked for. Nothing was tested.');
  });
  const diff = changes(before, snapshot(path.resolve(settings.root)));
  // The engine drops its own import files; anything else that is gone or empty was somebody's work.
  const own = (f) => !/\.(import|uid)$/.test(f);
  // A file left with nothing in it is as lost as a deleted one.
  for (const [word, files] of [['deleted', diff.removed.filter(own)], ['emptied', diff.emptied.filter(own)]]) {
    for (const file of files.slice(0, SHOWN)) defect(report, 'files', `${word} by this run: ${file}`);
    if (files.length > SHOWN) defect(report, 'files', `${files.length - SHOWN} more files ${word} by this run`);
  }
  for (const [word, files] of Object.entries(diff)) {
    if (files.length) note(report, `${word} by this run: ${files.slice(0, SHOWN).join(', ')}${files.length > SHOWN ? ` and ${files.length - SHOWN} more` : ''}`);
  }
}
