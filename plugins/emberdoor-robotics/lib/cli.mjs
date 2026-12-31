/**
 * `emberdoor robotics`: the commands of emberdoor-robotics. Node standard library only. The kernel starts `run`
 * (emberdoor-core/lib/plugin-commands.mjs) and passes its own functions in. No command here moves, flashes or arms anything.
 *
 * Exit codes: 0 nothing to settle, 1 something to settle, 2 could not measure.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assess } from './assess.mjs';
import { EXIT, inside, printFindings } from './common.mjs';
import { recordAnalysis, recordBuild, reviewFirmware } from './firmware.mjs';
import { reviewPackage } from './review.mjs';
import { simulate, writeSimulation } from './simulate.mjs';
import { checkWorkspace, printWorkspace } from './workspace.mjs';

const USAGE = `usage: emberdoor robotics <command>

  workspace [<path>]            the packages, the platform release they target and the quality level each declares
  review [<path>]               robot source: command topics with no limit, commands with no timeout, sleeping nodes
  simulate [--scenarios <dir>]  runs your own simulation and records what passed
  firmware [<path>]             firmware source and your analysis tool
  build <file> --config <file> --tool <compiler> [--name <variant>]   records one firmware build
  assess <use case>             the four steps of a robot use case, and what holds each one

  --json prints the result as JSON. Exit codes: 0 nothing to settle, 1 something to settle, 2 not measured.`;
const FLAGS = { '--scenarios': 'scenarios', '--config': 'config', '--tool': 'tool', '--name': 'name' };
const HERE = path.dirname(fileURLToPath(import.meta.url));
const json = (...p) => JSON.parse(fs.readFileSync(path.join(HERE, '..', ...p), 'utf8'));

function parse(args) {
  const opt = { json: false };
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') { opt.json = true; continue; }
    if (FLAGS[a]) { const v = args[i += 1]; if (!v || v.startsWith('--')) return { problem: `${a} needs a value` }; opt[FLAGS[a]] = v; continue; }
    if (a.startsWith('--')) return { problem: `unknown option ${a}` };
    rest.push(a);
  }
  return { opt, rest };
}

export async function run(args, { root, kernel, out = console.log, errOut = console.error, spawn = spawnSync }) {
  const [command, ...others] = args;
  if (!command || ['help', '--help', '-h'].includes(command)) { out(USAGE); return command ? EXIT.clean : EXIT.notMeasured; }
  const { opt, rest, problem } = parse(others);
  if (problem || !COMMANDS[command]) { errOut(`${problem ?? `unknown command: ${command}`}\n\n${USAGE}`); return EXIT.notMeasured; }
  const kit = kernel.industry;
  const stop = (text) => { errOut(`could-not-measure: ${text}`); return EXIT.notMeasured; };
  if (!kit) return stop('emberdoor-core is older than this plugin. Update both.');
  const base = inside(root, rest[0]);
  if (base === null || (rest[0] && !fs.existsSync(path.join(root, base)))) return stop(`${rest[0]} is not in this project`);
  const project = { root, kernel, kit, cfg: kit.config(root), today: kit.localToday(), spawn };
  return COMMANDS[command]({ project, base, opt, out, stop });
}

const end = (findings, unmeasured, stop) => (unmeasured.length ? stop(unmeasured.join('; ')) : findings.length ? EXIT.found : EXIT.clean);

const COMMANDS = {
  workspace({ project, base, opt, out, stop }) {
    const data = json('data', 'ros-releases.json');
    const r = checkWorkspace(project, data, base);
    if (opt.json) out(JSON.stringify(r, null, 2)); else printWorkspace(r, data, out);
    return end(r.findings ?? [], r.unmeasured, stop);
  },
  review({ project, base, opt, out, stop }) {
    const r = reviewPackage(project, base);
    if (opt.json) out(JSON.stringify(r, null, 2));
    else if (r.files) { printFindings(out, r.findings); out(`${r.files} robot source files, ${r.findings.length} places to look at. A limit can sit in another file: the reviewer decides.`); }
    return end(r.findings, r.unmeasured, stop);
  },
  simulate({ project, opt, out, stop }) {
    const r = simulate({ ...project, scenarios: opt.scenarios ?? null });
    if (r.unmeasured) return stop(r.unmeasured);
    const w = writeSimulation({ ...project, version: json('.claude-plugin', 'plugin.json').version }, r);
    if (opt.json) out(JSON.stringify(r.record, null, 2));
    else { printFindings(out, r.findings); for (const n of r.notes) out(n); out(`${w.line}. This says nothing about the hardware.`); out(`written: ${w.written.join(', ')}`); }
    return r.exitCode;
  },
  firmware({ project, base, opt, out, stop }) {
    const r = reviewFirmware(project, project.spawn, base);
    if (!r.tool.unmeasured) recordAnalysis(project, r.tool);
    if (opt.json) out(JSON.stringify(r, null, 2));
    else {
      printFindings(out, r.findings);
      out(`${r.files} source files, ${r.findings.length} places to look at without a tool.`);
      if (!r.tool.unmeasured) out(`your analysis tool: ${Object.entries(r.tool.counts).map(([k, n]) => `${n} ${k}`).join(', ') || '0 findings'} (exit code ${r.tool.exitCode}). These are the tool's words; whether a coding guideline is met is not said here.`);
    }
    return end([...r.findings, ...(r.tool.total ? [r.tool] : [])], [...r.unmeasured, ...(r.tool.unmeasured ? [r.tool.unmeasured] : [])], stop);
  },
  build({ project, base, opt, out, stop }) {
    const r = recordBuild(project, project.spawn, { ...opt, artefact: base });
    if (r.unmeasured) return stop(r.unmeasured);
    out(opt.json ? JSON.stringify(r.build, null, 2) : `recorded in firmware-build.json: ${r.build.artefactFile}, ${r.build.artefact.slice(0, 12)}, by ${r.build.toolchain}`);
    if (r.differs) out('build not reproducible: digests differ from an earlier build of the same commit, configuration and toolchain');
    return r.differs ? EXIT.found : EXIT.clean;
  },
  assess({ project, base, opt, out, stop }) {
    const pack = project.kit.industryPacks().find((p) => p.id === 'robotics')?.industry;
    if (!pack) return stop('the robotics pack comes with emberdoor-industry, which is not installed');
    if (!base) return stop('name the file of the use case');
    const lines = ['This lists records and whether they are there. It is not a statement of safety, and a closed step is a person\'s answer, not a result.', ...project.kit.noticesFor(['safety-certification'])];
    const r = assess({ ...project, pack, lines }, base);
    if (r.unmeasured) return stop(r.unmeasured);
    const file = path.join(project.kit.stateBase(project.root), 'blackboard', `robotics-${project.today}`, 'assess-robot-use-case.json');
    project.kit.writeFile(project.root, file, `${JSON.stringify(r.plan, null, 2)}\n`);
    if (opt.json) out(JSON.stringify(r.plan, null, 2));
    else {
      r.plan.waves.forEach((w, i) => { out(`${i + 1}. ${w.id}: ${w.gate.closed ? 'closed' : w.gate.ready ? 'open' : `waits for ${w.gate.waitsFor}`}`); if (w.gate.ready) for (const o of w.gate.open) out(`   - ${o}`); });
      for (const l of lines) out(l);
      out(`written: ${path.relative(project.root, file)}`);
    }
    return r.open.some((g) => g.length) ? EXIT.found : EXIT.clean;
  },
};
