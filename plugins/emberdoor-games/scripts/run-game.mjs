#!/usr/bin/env node
// run-game.mjs [project folder] [--engine <path>] [--run-only] [--json] [--allow-this-project]
// 0: the game ran to its marker without an error line and tests were executed. 1: defects.
// 2: could not be measured. Writes nothing in the project; the engine writes its import files.
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs, readGames, reasoned } from '../lib/config.mjs';
import { askAndRecord, isAllowed } from '../lib/consent.mjs';
import { PATTERNS, verifyRun } from '../lib/game-run.mjs';
import { readProject } from '../lib/project.mjs';
import { createReport, exitCode, print, unmeasured } from '../lib/report.mjs';
import { startedDirectly } from '../lib/entry.mjs';

const NOT_LOOKED_AT = 'whether the game is right, finished or fun; anything drawn on screen (headless draws nothing); paths through the game that this run did not take.';
const DEFAULT_TIMEOUT = 600;

/** Inside double quotes a shell reads none of these but the backslash, see isPlain. Nothing else is put in a command. */
const PLAIN_PATH = /^[\p{L}\p{N}_./\\: +@,=()'[\]-]+$/u;

/**
 * A backslash is only a folder separator on Windows. Elsewhere it is part of a name and a shell reads it,
 * and at the end of a path it takes away the closing quote, on every system.
 * Windows writes short folder names with a tilde (RUNNER~1), so there it is a plain character too.
 */
const isPlain = (p, platform) => PLAIN_PATH.test(platform === 'win32' ? p.replaceAll('~', '-') : p) && !p.endsWith('\\') && (platform === 'win32' || !p.includes('\\'));

export function consentAsk(program, root, engine, platform = process.platform) {
  const paths = [program, root, engine];
  if (!paths.every((p) => isPlain(p, platform))) {
    return 'a path holds characters a shell would read, so no command is printed: rename the folder or the engine, then run the check again';
  }
  const [script, project, godot] = paths.map((p) => `"${p}"`);
  return `a person runs this once, in their own terminal: node ${script} ${project} --engine ${godot} --allow-this-project`;
}

const positive = (v) => Number.isInteger(v) && v > 0;

function findTests(root, asked) {
  const names = Object.keys(PATTERNS.runners);
  const installed = names.filter((n) => fs.existsSync(path.join(root, PATTERNS.runners[n].marker)));
  const name = asked?.runner ?? (installed.length === 1 ? installed[0] : null);
  if (!name) return { why: installed.length ? `both ${installed.join(' and ')} are installed: choose games.tests.runner` : 'no test found: neither GUT nor gdUnit4 is in the project. To ask about the run alone, pass --run-only' };
  if (!names.includes(name)) return { why: `games.tests.runner must be ${names.join(' or ')}` };
  if (!installed.includes(name)) return { why: `${name} is not in the project (${PATTERNS.runners[name].marker} is missing)` };
  const dir = asked?.dir ?? 'res://test';
  if (typeof dir !== 'string' || !dir.startsWith('res://') || !fs.existsSync(path.join(root, dir.slice(6)))) {
    return { why: `the test folder ${dir} is not in the project: set games.tests.dir` };
  }
  return { tests: { name, dir } };
}

/** Everything the run needs, or the report says what is missing. */
function readSettings(report, root, args) {
  const project = readProject(root);
  if (!project) return void unmeasured(report, root, 'no project.godot here: this is not a Godot project folder');
  const config = readGames(root);
  if (config.error) return void unmeasured(report, '.emberdoor/config.json', config.error);
  const { games } = config;
  const run = games.run ?? {};
  const named = args.engine ?? games.engine;
  const engine = typeof named === 'string' && named ? path.resolve(root, named) : null;
  const ask = (key, what) => unmeasured(report, `games.${key}`, what);

  if (!engine) ask('engine', 'where is the Godot binary? Set games.engine or pass --engine');
  else if (!fs.existsSync(engine) || !fs.statSync(engine).isFile()) ask('engine', `no engine at ${engine}`);
  if (!positive(run.frames)) ask('run.frames', 'how many frames should the game run? A whole number; Emberdoor proposes none');
  if (typeof run.endMarker !== 'string' || !run.endMarker.trim()) ask('run.endMarker', 'which line does your game print when it has reached the point you care about?');
  if (!run.scene && !project.mainScene) ask('run.scene', 'the project has no main scene: which scene should start?');
  if (run.scene !== undefined && !/^res:\/\/.+\.t?scn$/.test(run.scene)) ask('run.scene', 'must be a scene path such as res://main.tscn');
  if (run.fps !== undefined && !positive(run.fps)) ask('run.fps', 'must be a whole number above zero');
  if (run.timeoutSeconds !== undefined && !(run.timeoutSeconds > 0)) ask('run.timeoutSeconds', 'must be a number above zero');
  const allowed = reasoned(run.allowedErrors, 'line');
  if (allowed.error) ask('run.allowedErrors', allowed.error);
  if (report.unmeasured.length) return undefined;

  const found = args['run-only'] ? {} : findTests(root, games.tests);
  if (found.why) unmeasured(report, 'tests', found.why);
  return {
    root, engine, project, allowed: allowed.entries, tests: found.tests ?? null, runOnly: Boolean(args['run-only']),
    frames: run.frames, endMarker: run.endMarker, scene: run.scene, fps: run.fps,
    timeoutSeconds: run.timeoutSeconds ?? DEFAULT_TIMEOUT,
  };
}

const askAtTerminal = async (question) => {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try { return await rl.question(question); } finally { rl.close(); }
};

export async function main(argv) {
  const args = parseArgs(argv, { values: ['engine'], flags: ['run-only', 'json', 'allow-this-project'] });
  const root = path.resolve(args._[0] ?? '.');
  const report = createReport();
  const done = () => print(report, { title: `Godot run: ${root}`, notLookedAt: NOT_LOOKED_AT, json: args.json });
  if (args.unknown.length) {
    unmeasured(report, 'arguments', `unknown option ${args.unknown.join(' ')}`);
    return done();
  }
  const settings = readSettings(report, root, args);
  if (!settings) return done();
  if (args['allow-this-project']) {
    const answer = await askAndRecord({ project: root, engine: settings.engine, interactive: Boolean(process.stdin.isTTY && process.stderr.isTTY), ask: askAtTerminal });
    process.stdout.write(answer.allowed ? 'Allowed. Run the check again without --allow-this-project.\n' : `Not allowed: ${answer.why}.\n`);
    return answer.allowed ? 0 : 2;
  }
  if (!isAllowed(root, settings.engine)) {
    unmeasured(report, 'first run', `not allowed yet: opening a project runs its code. ${consentAsk(path.resolve(process.argv[1]), root, settings.engine)}`);
    return done();
  }
  await verifyRun(report, settings);
  done();
  return exitCode(report);
}

if (startedDirectly(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => {
    process.stderr.write(`could not measure: ${e.message}\n`);
    process.exitCode = 2;
  });
}
