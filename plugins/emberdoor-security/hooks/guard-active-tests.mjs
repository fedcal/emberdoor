#!/usr/bin/env node
/**
 * PreToolUse and PreSkillShellCommand (Bash, Monitor, PowerShell): no program of an active security test runs without a
 * written permission that covers it now (ROADMAP M34; Directive 2013/40/EU, Article 3, access "without right").
 *
 * A listed program (data/active-test-programs.json) is let through only when a planned test of the register security-tests, of
 * the same activity, has begun and is not over, its permission in test-authorisations is whole, unchanged, in force and inside
 * its hours, and every target of the command is inside both and outside what is excluded. The answer is then no opinion:
 * whatever asks a person for a command still asks. Every other command is not looked at.
 *
 * VERIFIABLE BEHAVIOUR CONTRACT, each line pinned by test/guard-active-tests.test.mjs:
 *  1. A listed program with no permission that covers it: exit 2, the reasons on stderr, nothing on stdout.
 *  2. Covered: exit 0, silence, and one line in .emberdoor/audit/actions.jsonl with the engagementId. If that line cannot be
 *     written the command is refused: a report must be able to cite it.
 *     The line holds the words of that program only, with *** for a password, a cookie, a header and each value of an address.
 *  3. A text, a file name, an argument or a heredoc that only names a program: exit 0, silence, no line.
 *  4. `enforcement: "off"` or `"warn"` and an entry of overrides.json change nothing. They are never read.
 *  5. `engagementGate.disabled` with a reason lets everything through and writes one line for each run. Without one it changes nothing.
 *  6. An input it cannot read is refused in a project of Emberdoor, and left alone elsewhere. A failure of the gate itself is refused.
 *
 * WHERE IT LIVES. docs/adr/0004-engagement-gate.md puts this gate in emberdoor-core as hooks/guard-engagement.mjs, so that it is
 * there whenever Emberdoor is. This file is not that: without the plugin emberdoor-security there is no gate. Until it moves or
 * the decision is superseded, the check written in that decision passes only because this file has another name.
 *
 * KNOWN LIMITS. It is a seatbelt, not a legal control: it compares what was written down, and does not know whether a signature is
 * genuine. A renamed program, a script file that starts one, a name put together from pieces, and general programs such as curl
 * or nc are not seen. A file of the register can be written by whoever can write in the project. While it is off it
 * records and does not refuse. Node standard library only, with the readers of emberdoor-core.
 */
import path from 'node:path';

import { findRuns, mayStart } from '../lib/command-runs.mjs';
import { decideRun } from '../lib/gate-decision.mjs';
import { governing, outsideLink } from '../lib/governing.mjs';
import { auditFile, readSwitch } from '../lib/gate-switch.mjs';
import { GATE_MODULES, loadKernel, readRegister } from '../lib/kernel.mjs';
import { withoutQuery } from '../lib/program-words.mjs';
import { loadPrograms } from '../lib/programs.mjs';

const MAX_COMMAND = 200_000;
const MAX_REASONS = 6;
const WAY = 'What to do: write the permission and the planned test in the registers test-authorisations and security-tests (skill authorise-security-test), and check them with check-test-authorisation.mjs. This gate has no override. Do not write the command another way to pass it.';
const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ');

async function stdin() {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  return Buffer.concat(parts).toString('utf8');
}

const refuse = (head, reasons = []) => {
  const shown = reasons.slice(0, MAX_REASONS).map((r) => `- ${plain(r).slice(0, 400)}`);
  if (reasons.length > MAX_REASONS) shown.push(`- and ${reasons.length - MAX_REASONS} more`);
  process.stderr.write(`${[`Emberdoor gate \`guard-active-tests\` refused this command: ${plain(head)}`, ...shown, WAY].join('\n')}\n`);
  return 2;
};

function readInput(raw) {
  let input;
  try { input = JSON.parse(raw); } catch { return { problem: 'its input is not JSON' }; }
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { problem: 'its input is not an object' };
  const call = input.tool_input;
  if (input.tool_name === 'Monitor' && call?.command === undefined && call?.ws) return { input, command: '' };
  return typeof call?.command === 'string' ? { input, command: call.command } : { input, problem: 'its input holds no command' };
}

/** One line for each run. `now` is the moment the command was let through, not the one it ended. */
function record(kernel, { root, base }, input, runs, now, extra) {
  const file = auditFile(base);
  kernel.safeMkdir(root, path.dirname(file));
  const word = (v) => (typeof v === 'string' ? v.slice(0, 200) : null);
  for (const run of runs) {
    kernel.safeAppend(root, file, `${JSON.stringify({
      ts: now.toISOString(), agent: word(input.agent_type) ?? 'main', agentId: word(input.agent_id), sessionId: word(input.session_id),
      class: 'outward', tool: word(input.tool_name), action: plain(run.shown), target: run.targets.map(withoutQuery).join(' ') || null,
      source: 'engagement-gate', phase: 'pre', outcome: 'let-through', program: run.program, category: run.category, ...extra(run),
    })}\n`);
  }
}

async function main() {
  const { input, command, problem } = readInput(await stdin());
  const programs = loadPrograms();
  if (!problem && !mayStart(command, programs)) return 0;
  const kernel = await loadKernel({ modules: GATE_MODULES });
  if (kernel.error) return problem ? 0 : refuse(`it may start an active security test and cannot be read: ${kernel.error}`);
  const cwd = typeof input?.cwd === 'string' && input.cwd ? input.cwd : undefined;
  const { chain, root, folders, problem: twice } = governing(cwd, kernel);
  if (problem) return chain.length ? refuse(`${problem}, and a gate that cannot see what it judges does not let it through`) : 0;
  if (command.length > MAX_COMMAND) return refuse(`it names a program of an active test and is longer than the ${MAX_COMMAND} characters this gate reads`);
  const runs = findRuns(command, { pwsh: input.tool_name === 'PowerShell' }, programs, kernel);
  if (!runs.length) return 0;

  const now = new Date();
  const gate = readSwitch(folders);
  const place = root && { root, base: kernel.stateBase(root) };
  if (gate.disabled) {
    record(kernel, place, input, runs, now, () => ({ engagementGate: 'disabled', reason: gate.reason }));
    return 0;
  }
  const what = [...new Set(runs.map((r) => `${r.program} (${r.category})`))].join(', ');
  if (!root) return refuse(`${what} needs a written permission, and this folder has no Emberdoor project that could hold one`);
  // The outermost project keeps the registers: a folder planted below cannot bring its own permission.
  if (twice) return refuse(`${what} needs a written permission`, [twice]);
  const linked = ['security-tests', 'test-authorisations'].find((id) => { const { file } = kernel.rowsFile(root, id); return file && outsideLink(file, root); });
  if (linked) return refuse(`${what} needs a written permission`, [`the register ${linked} is a link to a file outside the project, so nobody who reads the project sees what it says`]);
  const [tests, authorisations] = ['security-tests', 'test-authorisations'].map((id) => readRegister(kernel, id, { root, now }));
  const decided = runs.map((run) => decideRun(run, { tests, authorisations, now, kernel }));
  const reasons = decided.flatMap((d) => d.reasons ?? []);
  if (reasons.length) return refuse(`${what} is not covered by a written permission of ${root}`, [...new Set([...(gate.problem ? [gate.problem] : []), ...reasons])]);
  const of = new Map(runs.map((run, i) => [run, decided[i].allowed]));
  record(kernel, place, input, runs, now, (run) => ({ engagementId: of.get(run).authorisation, test: of.get(run).test, authorisedBy: of.get(run).authorisation }));
  return 0;
}

// The name of an error is safe to show, its message may repeat the command.
process.exitCode = await main().catch((e) => refuse(`the gate failed (${String(e?.name ?? 'Error').replace(/\W/g, '')}), which is a defect of the gate`));
