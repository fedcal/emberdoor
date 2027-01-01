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
 * VERIFIABLE BEHAVIOUR CONTRACT, each line pinned by test/guard-test-authorization.test.mjs:
 *  1. A listed program with no permission that covers it: exit 2, the reasons on stderr, nothing on stdout.
 *  2. Covered: exit 0, silence, and one line in .emberdoor/audit/actions.jsonl with the authorizationId. If that line cannot be
 *     written the command is refused: a report must be able to cite it.
 *     The line holds the words of that program only, with *** for a password, a cookie, a header and each value of an address.
 *  3. A text, a file name, an argument or a heredoc that only names a program: exit 0, silence, no line.
 *  4. `enforcement: "off"` or `"warn"` and an entry of overrides.json change nothing. They are never read.
 *  5. `testAuthorizationGate.disabled` with a reason lets everything through and writes one line for each run, and one
 *     for a command it did not read (7): "not read: too long", with the names in it. Without a reason it changes nothing.
 *  6. While the gate is on, an input it cannot read is refused in a project of Emberdoor, and left alone elsewhere. Off, it gets a line as in 5. A failure of the gate itself is refused.
 *  7. While the gate is on, a command that names a listed program as a word of its own and is longer than MAX_COMMAND, or takes
 *     more work than the kernel's budget (lib/judge-budget.mjs), or starts more than MAX_RUNS different runs, is refused with that reason,
 *     well before the time limit of the hook: a hook that is stopped decides nothing. While it is off none of this refuses.
 *
 * WHY IT IS HERE AND NOT IN emberdoor-security: docs/adr/0004-engagement-gate.md. Switching that plugin off removes no gate.
 *
 * KNOWN LIMITS. It is a seatbelt, not a legal control: it compares what was written down, and does not know whether a signature is
 * genuine. Whoever can write in the project can write a register.
 *  - Not seen: a renamed program, a make target, a script file that the same command does not write, a wrapper that is not in the closed
 *    list of lib/test-authorization/starters.mjs, the arguments a project gives to its own program, a name put together from
 *    pieces, an image or a service under another name, and a general program such as curl or nc.
 *  - A text for another system (ssh) is read as a POSIX shell reads it, whatever shell answers there.
 *  - The hours are judged when the command is given. A run after `sleep`, `at`, `watch` or a timer is refused; another way to wait
 *    (`read -t`, `wait`, a slow command before it) is not seen. A long run, or one left in the background, can go on after them.
 *  - A program that follows a redirection may ask another system: options that switch it on are refused, a default is not known.
 *  - It follows no name to its address, and judges the folder of the session, not one that a `cd` in the command leads to.
 *  - While it is off it records and does not refuse. Node standard library only.
 */
import path from 'node:path';

import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { findRuns, mayStart, wholeNames } from '../lib/test-authorization/command-runs.mjs';
import { withoutQuery } from '../lib/test-authorization/program-words.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';

/** The worst text we know at this length is read in well under a second (test/authorization-long.test.mjs): the hook has 15. */
const MAX_COMMAND = 64_000;
/** Each run is compared with each planned test. */
const MAX_RUNS = 50;
const MAX_REASONS = 6;
const WAY = 'What to do: write the permission and the planned test in the registers test-authorisations and security-tests (skill authorise-security-test), and check them with check-test-authorisation.mjs. This gate has no override. Do not write the command another way to pass it.';
const OWN_SCRIPT = ' If this is a script of your own and not that program, give it another name.';
const WAY_TOO_LARGE = 'What to do: split it into shorter commands, each is judged by itself, and write a long text to a file with the Write tool. This is about the size of the command, not about a permission: it is refused also when the permission is there. Do not write the command another way to pass it.';
const WAY_NO_RECORD = 'What to do: free space on the disk, or give back the right to write to that file and its folder, or put a plain file where a link or a folder stands; then give the command again. No active test runs without its line in the record, also while this gate is switched off. This says nothing about the permission.';
const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ');

async function stdin() {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  return Buffer.concat(parts).toString('utf8');
}

const refuse = (head, reasons = [], way = WAY) => {
  const shown = reasons.slice(0, MAX_REASONS).map((r) => `- ${plain(r).slice(0, 400)}`);
  if (reasons.length > MAX_REASONS) shown.push(`- and ${reasons.length - MAX_REASONS} more`);
  process.stderr.write(`${[`Emberdoor gate \`guard-test-authorization\` refused this command: ${plain(head)}`, ...shown, way].join('\n')}\n`);
  return 2;
};

function readInput(raw) {
  let input;
  try { input = JSON.parse(raw); } catch { return { problem: 'its input is not JSON' }; }
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { problem: 'its input is not an object' };
  const call = input.tool_input;
  if (input.tool_name === 'Monitor' && call?.command === undefined && call?.ws) return { input, command: '' };
  return typeof call?.command === 'string' ? { input, command: call.command } : { input, problem: 'hook input was unreadable: it holds no command' };
}

/** The record could not be written: the reason is on the disk, not in the gate and not in the permission. */
class NoRecord extends Error {}

/** One line for each run. `now` is the moment the command was let through, not the one it ended. */
function record({ tools, auditFile }, { root, base }, input, runs, now, extra) {
  const file = auditFile(base);
  const word = (v) => (typeof v === 'string' ? v.slice(0, 200) : null);
  // One write for all: a line for each of thousands of runs must not take the time of thousands of writes.
  const lines = runs.map((run) => `${JSON.stringify({
      ts: now.toISOString(), agent: word(input.agent_type) ?? 'main', agentId: word(input.agent_id), sessionId: word(input.session_id),
      class: 'outward', tool: word(input.tool_name), action: plain(run.shown), target: run.targets.map(withoutQuery).join(' ') || null,
      source: 'test-authorization-gate', phase: 'pre', outcome: 'let-through', program: run.program, category: run.category, ...extra(run),
  })}\n`);
  try {
    tools.safeMkdir(root, path.dirname(file));
    tools.safeAppend(root, file, lines.join(''));
  } catch (e) {
    const why = /^E[A-Z]+$/.test(e?.code ?? '') ? e.code : 'it is not a plain file, or its folder is not a plain folder';
    throw new NoRecord(`its line could not be written in the record ${path.relative(root, file)} (${why})`);
  }
}

/** The names in a command that is not read, with the budget of all other work. Where that runs out, those in the text as it stands. */
function namesOf(command, programs) {
  const stopped = {};
  startBudget((past) => { stopped.past = past; });
  try { return wholeNames(command, programs); } catch (e) { if (!stopped.past) throw e; } finally { stopBudget(); }
  return wholeNames(command, programs, { asTyped: true });
}

/** What was not read whole: nothing when no listed program is in it as a word of its own, so that "hydrate" is no program. */
function notRead(command, programs, why, short) {
  const { names, hidden } = namesOf(command, programs);
  if (!names.length && !hidden) return { runs: [] };
  const holds = names.length ? `it names ${names.slice(0, 5).join(', ')}, of the programs of an active test,` : 'it holds letters written as codes, which can spell a program of an active test,';
  return { tooLarge: `${holds} and ${why}`, unread: `not read: ${short}, ${command.length} characters; ${holds.replace(/,$/, '')}` };
}

/** What the command starts, or `{ tooLarge, unread }`: the work is counted, so the answer does not depend on how fast the machine is. */
function runsOf(command, input, programs, tools) {
  const stopped = {};
  startBudget((past) => { stopped.past = past; });
  try {
    return { runs: findRuns(command, { pwsh: input.tool_name === 'PowerShell' }, programs, tools) };
  } catch (e) {
    if (!stopped.past) throw e;
    return notRead(command, programs, stopped.past === 'time' ? 'the time to read it has run out' : 'takes more work to read than this gate does for one command', 'too much work');
  } finally { stopBudget(); }
}

async function main() {
  const { input, command, problem } = readInput(await stdin());
  let programs;
  try { programs = loadPrograms(); } catch (e) {
    process.stderr.write(`Emberdoor gate \`guard-test-authorization\` refuses every shell command: its list of programs, data/active-test-programs.json in the plugin emberdoor-core, ${e?.code === 'ENOENT' ? 'is missing' : 'cannot be used'}. This is a damaged installation, not a missing permission.\nWhat to do: update or reinstall the plugin emberdoor-core with /plugin, then start a new session.\n`);
    return 2;
  }
  // The length comes first: also the cheap look reads every character several times.
  const long = !problem && command.length > MAX_COMMAND ? notRead(command, programs, `is longer than the ${MAX_COMMAND} characters this gate reads`, 'too long') : null;
  if (!problem && (long ? long.runs : !mayStart(command, programs))) return 0;
  // Most commands end above: the readers of the kernel are loaded only for the others.
  const [{ gateTools: tools, readGateRegister }, { decideRun }, { auditFile, readSwitch }, { governing, outsideLink }] = await Promise.all([
    import('../lib/test-authorization.mjs'), import('../lib/test-authorization/authorization-decision.mjs'), import('../lib/test-authorization/gate-switch.mjs'), import('../lib/test-authorization/governing.mjs'),
  ]);
  const writer = { tools, auditFile };
  const cwd = typeof input?.cwd === 'string' && input.cwd ? input.cwd : undefined;
  const { chain, root, folders, problem: twice } = governing(cwd, tools);
  const gate = readSwitch(folders);
  if (problem && !gate.disabled) return chain.length ? refuse(`${problem}, and a gate that cannot see what it judges does not let it through`) : 0;
  const { runs, tooLarge, unread } = problem ? { unread: `not read: ${problem}` } : long ?? runsOf(command, input, programs, tools);
  if (runs?.length === 0) return 0;

  const now = new Date();
  const place = root && { root, base: tools.stateBase(root) };
  if (gate.disabled) {
    // Off, it gives no opinion (ADR 0004): every run gets its line, however many, and a command it could not read gets one that says so.
    const rows = unread ? [{ shown: unread, targets: [], program: null, category: null }] : runs;
    record(writer, place, input ?? {}, rows, now, () => ({ testAuthorizationGate: 'disabled', reason: gate.reason }));
    return 0;
  }
  if (tooLarge) return refuse(tooLarge, [], WAY_TOO_LARGE);
  // Equal runs get one answer, and each gets its line.
  const different = new Map(runs.map((run) => [JSON.stringify(run), run]));
  if (different.size > MAX_RUNS) return refuse(`it starts ${different.size} different runs of an active test, and this gate judges at most ${MAX_RUNS} in one command`, [], WAY_TOO_LARGE);
  const way = runs.some((run) => run.script) ? `${WAY}${OWN_SCRIPT}` : WAY;
  const what = [...new Set(runs.map((r) => `${r.program} (${r.category})`))].join(', ');
  if (!root) return refuse(`${what} needs a written permission, and this folder has no Emberdoor project that could hold one`, [], way);
  // The outermost project keeps the registers: a folder planted below cannot bring its own permission.
  if (twice) return refuse(`${what} needs a written permission`, [twice], way);
  const linked = ['security-tests', 'test-authorisations'].find((id) => { const { file } = tools.rowsFile(root, id); return file && outsideLink(file, root); });
  if (linked) return refuse(`${what} needs a written permission`, [`the register ${linked} is a link to a file outside the project, so nobody who reads the project sees what it says`], way);
  const [tests, authorisations] = ['security-tests', 'test-authorisations'].map((id) => readGateRegister(id, { root, now }));
  const decided = new Map([...different].map(([key, run]) => [key, decideRun(run, { tests, authorisations, now, kernel: tools })]));
  const reasons = [...decided.values()].flatMap((d) => d.reasons ?? []);
  if (reasons.length) return refuse(`${what} is not covered by a written permission of ${root}`, [...new Set([...(gate.problem ? [gate.problem] : []), ...reasons])], way);
  record(writer, place, input, runs, now, (run) => {
    const { authorisation, test } = decided.get(JSON.stringify(run)).allowed;
    return { authorizationId: authorisation, test, authorisedBy: authorisation };
  });
  return 0;
}

// The name of an error is safe to show, its message may repeat the command.
process.exitCode = await main().catch((e) => (e instanceof NoRecord ? refuse(e.message, [], WAY_NO_RECORD) : refuse(`the gate failed (${String(e?.name ?? 'Error').replace(/\W/g, '')}), which is a defect of the gate`)));
