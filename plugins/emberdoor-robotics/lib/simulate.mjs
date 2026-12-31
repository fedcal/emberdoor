/**
 * Runs the user's own simulation and records what it says (REQ-CONS-IND-046, -048, -052). Node standard library only.
 *
 * The digest of every file under robotics.hardwarePaths is taken before the run, so a file that changes while it runs is not covered by it.
 * What passed is read from the result files written during the run, never from the exit code alone.
 */
import fs from 'node:fs';
import path from 'node:path';

import { EXIT, full, isObject, schemaProblem } from './common.mjs';

const attr = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find((x) => x !== undefined) ?? '';

/** [{ name, state: passed | failed | skipped }], or null for a file in another form. */
export function casesOf(text, file) {
  if (/\.xml$/i.test(file)) {
    if (!/<testsuites?\b/.test(text)) return null;
    return [...text.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)].map((m) => ({
      name: [attr(m[1], 'classname'), attr(m[1], 'name')].filter(Boolean).join(' '),
      state: /<(?:failure|error)\b/.test(m[3] ?? '') ? 'failed' : /<skipped\b/.test(m[3] ?? '') || /^(?:notrun|skipped|disabled)$/i.test(attr(m[1], 'status')) ? 'skipped' : 'passed',
    }));
  }
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  const list = Array.isArray(doc) ? doc : doc?.scenarios ?? doc?.results ?? doc?.tests;
  if (!Array.isArray(list) || !list.every((x) => isObject(x) && (typeof x.passed === 'boolean' || typeof x.status === 'string'))) return null;
  return list.map((x) => ({ name: String(x.name ?? x.id ?? ''), state: x.passed === true || /^(?:passed|pass|ok|success)$/i.test(x.status ?? '') ? 'passed' : /^(?:skipped|notrun)$/i.test(x.status ?? '') ? 'skipped' : 'failed' }));
}

/**
 * A simulation that starts by writing to a board is not a simulation. Launching a robot graph can be one: whether a
 * simulator or an arm answers cannot be told from the words, so the gate asks the person before the agent starts this
 * command (settingsStartedBy in the kernel's lib/actuation-words.mjs). Every command of the line is judged.
 */
const CAN_BE_SIMULATED = new Set(['ros2', 'ros1', 'rostopic', 'rosparam', 'gz-topic']);
const reachesHardware = (kit, root, command) => kit.commandReaches(root, command).find((hit) => !CAN_BE_SIMULATED.has(hit.id)) ?? null;

function settings(cfg) {
  const s = cfg.robotics?.simulation;
  for (const [key, why] of [['command', 'how you run your scenarios'], ['scenarios', 'the folder that holds them'], ['resultGlob', 'where the results land']]) if (!full(s?.[key])) return { problem: `robotics.simulation.${key} is not set: ${why}` };
  return s;
}

/** Runs it once. { unmeasured } or { record, check, findings }. */
export function simulate({ root, cfg, kernel, spawn, scenarios: given = null, now = () => new Date() }) {
  const kit = kernel.industry;
  const s = settings(cfg);
  if (s.problem) return { unmeasured: s.problem };
  const folder = (given ?? s.scenarios).replace(/^\.\//, '').replace(/\/+$/, '');
  if (!kit.confineTarget(folder)) return { unmeasured: 'the folder of the scenarios is not inside the project' };
  const reaches = reachesHardware(kit, root, s.command);
  if (reaches) return { unmeasured: `robotics.simulation.command reaches hardware ("${reaches.program}" ${reaches.what}), so it was not started. A simulation command must not` };
  const files = kit.files(root, [`${folder}/**`]).files.filter((f) => !/(?:^|\/)(?:\.|README|__)/.test(f));
  const startedAt = now();
  const paths = cfg.robotics?.hardwarePaths;
  const control = Array.isArray(paths) && paths.length ? kit.controlFiles(root, paths) : { files: {}, problem: null };
  if (control.problem) return { unmeasured: control.problem };
  let result = { status: null };
  let cases = [];
  const findings = [];
  const notes = [];
  if (!files.length) findings.push({ text: `0 scenarios in ${folder}: nothing was simulated` });
  else {
    result = spawn(s.command, { cwd: root, shell: true, encoding: 'utf8', timeout: 540_000, maxBuffer: 40_000_000, env: { ...process.env, EMBERDOOR_SCENARIOS: folder } });
    if (result.error || result.status === null || result.status === 126 || result.status === 127) return { unmeasured: `the simulation did not run to its end (${result.error?.code ?? result.signal ?? `exit ${result.status}`})` };
    const fresh = kit.files(root, [s.resultGlob.replace(/^\.\//, '')]).files.filter((f) => fs.statSync(path.join(root, f)).mtimeMs >= startedAt.getTime() - 1500);
    if (!fresh.length) return { unmeasured: `the run wrote no result under ${s.resultGlob}` };
    for (const f of fresh) {
      const found = casesOf(kernel.readInside(root, path.join(root, f)) ?? '', f);
      if (found === null) return { unmeasured: `${f} is not JUnit XML or a JSON list of results` };
      cases = cases.concat(found);
    }
    if (!cases.length) findings.push({ text: '0 scenarios in the results: nothing was simulated' });
    for (const c of cases.filter((x) => x.state !== 'passed')) findings.push({ text: `${c.state}: ${c.name.slice(0, 120) || 'a scenario with no name'}` });
    if (cases.length && cases.length < files.length) findings.push({ text: `${files.length} scenario files and ${cases.length} results: some did not run` });
    if (result.status !== 0) findings.push({ text: `the simulation command ended with exit code ${result.status}` });
  }
  const passed = cases.filter((c) => c.state === 'passed').length;
  const scenarios = files.length && cases.length ? Math.max(cases.length, files.length) : 0;
  const finishedAt = now();
  const commit = kit.git(root, ['rev-parse', 'HEAD'])?.trim() ?? null;
  const dirty = (kit.git(root, ['status', '--porcelain=v1']) ?? '').trim() !== '';
  if (!Object.keys(control.files).length) notes.push('robotics.hardwarePaths is not set, so no gate knows which change makes this result old');
  const failed = findings.length ? Math.max(scenarios - passed, 1) : 0;
  const record = { format: 'emberdoor-simulation/1', scenarios, passed, failed, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), commit, workingTreeChanged: dirty, cases, files: control.files, note: 'What a simulator printed. It says nothing about the hardware.' };
  return { record, findings, notes, exitCode: findings.length ? EXIT.found : EXIT.clean, seconds: finishedAt - startedAt };
}

/** simulation.json for the gate, check-result.v1 for the record, handoff.v2 for the traces of emberdoor-industry. */
export function writeSimulation({ root, kernel, version }, r) {
  const { industry: kit } = kernel;
  const base = kit.stateBase(root);
  const { record } = r;
  const line = `scenarios passed: ${record.passed} of ${record.scenarios} ${record.commit ? `at ${record.commit}${record.workingTreeChanged ? ' with changes on top' : ''}` : '(the project has no commit)'}`;
  const wave = `robotics-${kit.localToday()}`;
  const check = {
    schema: 'check-result.v1', producedBy: 'emberdoor robotics simulate', checkId: 'gate-simulation', plugin: 'emberdoor-robotics', kind: 'script', target: 'lib/simulate.mjs',
    status: r.exitCode === EXIT.clean ? 'pass' : 'fail', exitCode: r.exitCode, reason: null, evidence: [{ kind: 'measurement', ref: line }, ...r.findings.slice(0, 20).map((f) => ({ kind: 'measurement', ref: f.text.slice(0, 600) }))], startedAt: record.startedAt, finishedAt: record.finishedAt, durationMs: Math.max(0, r.seconds), tool: { name: 'emberdoor', version },
  };
  const at = (...p) => path.join(base, ...p);
  const checkFile = at('blackboard', wave, 'gate-simulation.json');
  const hand = {
    schema: 'handoff.v2', producedBy: 'robotics-engineer', to: ['emberdoor-industry'], wave, status: 'complete', requestedAction: 'Use this result as record b07 in the evidence index and the hazard trace.', expectedOutput: 'nothing',
    artifacts: [{ path: path.relative(root, checkFile).split(path.sep).join('/'), schema: 'check-result.v1' }], summary: `${line}. This says nothing about the hardware.`,
  };
  const bad = schemaProblem(kernel, 'check-result.v1', check) ?? schemaProblem(kernel, 'handoff.v2', hand);
  if (bad) throw new Error(bad);
  const files = [[at('robotics', 'simulation.json'), record], [checkFile, check], [at('blackboard', wave, 'gate-simulation.handoff.json'), hand]];
  for (const [file, doc] of files) kit.writeFile(root, file, `${JSON.stringify(doc, null, 2)}\n`);
  return { line, written: files.map(([f]) => path.relative(root, f)) };
}
