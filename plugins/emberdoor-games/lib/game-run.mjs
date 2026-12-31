// The run and the tests of a Godot project, judged by what was printed and not by the exit code.
import fs from 'node:fs';
import path from 'node:path';
import { runEngine, withTempHome } from './engine.mjs';
import { SHOWN, namesOf } from './changed-files.mjs';
import { silentFailures } from './imports.mjs';
import { errorLines, hasMarker, testCounts } from './log.mjs';
import { defect, note, unmeasured } from './report.mjs';
import { differences, look, savesFolder } from './saves.mjs';
import { changes, snapshot } from './snapshot.mjs';

export const PATTERNS = JSON.parse(fs.readFileSync(new URL('../data/godot.json', import.meta.url), 'utf8'));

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
  let earlier = [];
  try { earlier = silentFailures(s.root, r.output); } catch (e) { unmeasured(report, 'import', `imports that failed in an earlier run were not looked for: ${e.code ?? e.message}`); }
  const said = [r.output, ...earlier].join('\n');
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

/** What the run did to the files of the project: every one is named, and one that is gone or empty is a fault. */
function reportFiles(report, { changed, created, removed, emptied }) {
  // The engine drops its own import files; anything else that is gone or empty was somebody's work.
  const own = (f) => !/\.(import|uid)$/.test(f);
  const lost = [['deleted', removed.filter(own)], ['emptied', emptied.filter(own)]].filter(([, files]) => files.length);
  const noted = [['changed', changed], ['created', created], ['removed', removed.filter((f) => !own(f))], ['emptied', emptied.filter((f) => !own(f))]].filter(([, files]) => files.length);
  const names = namesOf([...lost, ...noted]);
  for (const [word, files] of lost) {
    // A file left with nothing in it is as lost as a deleted one.
    for (const said of files.length > SHOWN ? [names(files)] : files) defect(report, 'files', `${word} by this run: ${said}`);
  }
  for (const [word, files] of noted) note(report, `${word} by this run: ${names(files)}`);
}

/** The saved games of the person: a game that writes to a full path reaches them, whatever home the engine was given. */
function reportSaves(report, { folder, why }, before) {
  const after = why ? { why } : look(folder);
  if (before.why ?? after.why) return void unmeasured(report, 'saved games', `they were not compared: ${before.why ?? after.why}`);
  const groups = differences(before.files, after.files);
  const names = namesOf(groups);
  for (const [word, files] of groups) {
    defect(report, 'saved games', `${word} while the check ran: ${names(files)}, in ${folder}. The game may write there by its full path, or another program did: another copy of the game, a cloud folder that syncs, a backup`);
  }
  if (!groups.length) note(report, `saved games of this game on this computer: ${before.files.size ? `${before.files.size} files, with the names, sizes and times they had` : 'none'}, in ${folder}`);
  return undefined;
}

/** The files of the project, or why they cannot be compared. */
function filesOf(root) {
  try { return { files: snapshot(path.resolve(root)) }; } catch (e) { return { why: e.code ?? e.message }; }
}

/** Runs the steps in order and says what the engine did to the files of the project and to the saved games. */
export async function verifyRun(report, settings) {
  const before = filesOf(settings.root);
  const saves = savesFolder(settings.root);
  const saved = saves.why ? { why: saves.why } : look(saves.folder);
  await withTempHome(async (home) => {
    if (!await checkVersion(report, settings, home)) return;
    if (!await checkImport(report, settings, home)) return;
    await checkRun(report, settings, home);
    if (settings.tests) await checkTests(report, settings, home);
    else if (settings.runOnly) note(report, 'TESTS: not asked for. Nothing was tested.');
  });
  const after = before.why ? before : filesOf(settings.root);
  if (after.why) unmeasured(report, 'files', `what this run changed was not compared: ${after.why}`);
  else reportFiles(report, changes(before.files, after.files));
  reportSaves(report, saves, saved);
}
