#!/usr/bin/env node
/**
 * PreToolUse and PreSkillShellCommand (Bash, Monitor, PowerShell): a command that changes production, and that no written change
 * covers now, is asked about (ROADMAP M117, REQ-CONS-TECH-043).
 *
 * Off until the project writes, in .emberdoor/config.json, which of its own commands change production:
 *   "service": { "changeGate": { "enabled": true, "commands": [
 *     { "command": "kubectl apply", "target": "shop", "when": ["shop-prod"], "unless": ["--dry-run=client"] } ] } }
 * `target` is the name used in the register production-changes. `when`: words of which one stands in the command when it is about
 * production. `unless`: words that make it change nothing.
 *
 * VERIFIABLE BEHAVIOUR CONTRACT, each line pinned by test/guard-change.test.mjs:
 *  1. Off or absent: exit 0, silence, no line in the record.
 *  2. A listed command, and no change that names the target, is agreed and is inside its time: `ask`, with what is missing. An
 *     agreed change that covers it: exit 0, silence, and one line in .emberdoor/audit/actions.jsonl with the changeId.
 *  3. An open emergency with a reason covers it as well, and the line holds the reason.
 *  4. Every other command: exit 0, silence. A text or a file that only names a listed command is no run of it.
 *  5. A word that decides and is not written out, a run that starts later, a command too long to be read that holds the words of a
 *     listed one: `ask`. A setting that cannot be used: `ask` on every shell command, until it is put right.
 *  6. On a command that a skill injects there is nobody to ask: the answer is a refusal (exit 2) with the same reasons. Claude
 *     Code turns `ask` into a refusal by itself where no person answers (claude -p).
 *  7. `enforcement` and overrides.json are not read: the gate has a switch of its own.
 *
 * KNOWN LIMITS. It compares what was written down, and whoever can write in the project can write a change. A command the project
 * did not list, what a script or a task runs inside, a renamed program and a name put together from pieces are not seen, nor is
 * the context a tool has chosen before (`kubectl config use-context`), unless `when` is left out. It judges the moment the
 * command is given. Node standard library only.
 */
import path from 'node:path';

import { configState, decide, emberdoorInitialised, noOpinion, oneLine, readConfig, readGateInput, recordMetric } from '../lib/emberdoor.mjs';
import { isHookEnd } from '../lib/hook-end.mjs';
import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { readPlain } from '../lib/safe-write.mjs';
import { stateBases, stateFiles } from '../lib/state-folders.mjs';
import { governing } from '../lib/test-authorization/governing.mjs';

/** As the gate of active tests: the reader answers well inside the time of the hook up to here. */
const MAX_COMMAND = 64_000;
const MAX_REASONS = 6;
const WAY = 'What to do: write the change in the register production-changes (`emberdoor register show production-changes`) and let a person agree to it, or say yes here if this change is meant now. For an emergency, write a row of the kind "emergency" with its reason.';

/** Each project above the folder that switched the gate on, with its own list and its own register. */
function switchedOn(cwd) {
  const { chain } = governing(cwd, { stateBases });
  return chain.flatMap((root) => stateFiles(root, 'config.json').flatMap((file) => {
    const setting = readConfig(root, { file }).config.service?.changeGate;
    if (setting !== undefined) return setting?.enabled === true ? [{ root, setting }] : [];
    // A file that cannot be read may have switched it on: when its text names the gate, it is not taken as off.
    let text = '';
    try { text = readPlain(file); } catch { return []; }
    return configState(root) === 'unreadable' && text.includes('changeGate') ? [{ root, setting: null }] : [];
  }));
}

function answer(input, root, head, reasons) {
  const shown = reasons.slice(0, MAX_REASONS).map((r) => `- ${oneLine(r).slice(0, 400)}`);
  if (reasons.length > MAX_REASONS) shown.push(`- and ${reasons.length - MAX_REASONS} more`);
  const event = input.hook_event_name === 'PreSkillShellCommand' ? 'PreSkillShellCommand' : 'PreToolUse';
  const kind = event === 'PreToolUse' ? 'ask' : 'deny';
  recordMetric(root, { kind: kind === 'ask' ? 'gate_escalated' : 'gate_blocked', gate: 'production-change', tool: String(input.tool_name ?? '').slice(0, 200) });
  decide(event, kind, [`Emberdoor gate \`guard-change\`: ${oneLine(head)}`, ...shown, WAY].join('\n'));
}

async function judge(input, projects) {
  const command = input.tool_input?.command;
  if (typeof command !== 'string') {
    if (input.tool_name === 'Monitor' && input.tool_input?.ws) return null;
    return { root: projects[0].root, head: 'its input holds no command, so it cannot tell whether this changes production.', reasons: [] };
  }
  const [{ readSetting, changesIn, coverOf, namedIn }, { gateTools: tools, readGateRegister }, { auditFile }, { outsideLink }, { writeRuns, NoRecord }] = await Promise.all([
    import('../lib/change-gate.mjs'), import('../lib/test-authorization.mjs'), import('../lib/test-authorization/gate-switch.mjs'), import('../lib/test-authorization/governing.mjs'), import('../lib/run-lines.mjs'),
  ]);
  const now = new Date();
  const covered = [];
  for (const { root, setting } of projects) {
    const { commands, problems } = setting ? readSetting(setting) : { commands: [], problems: ['the file cannot be read'] };
    if (problems.length) return { root, head: 'service.changeGate in config.json is on and cannot be used, so no command can be told from one that changes production. Put it right with the Edit tool.', reasons: problems };
    const stopped = {};
    let found;
    startBudget((past) => { stopped.past = past; });
    try {
      if (command.length > MAX_COMMAND) stopped.past = 'length';
      else found = changesIn(command, commands, { pwsh: input.tool_name === 'PowerShell' }, tools);
    } catch (e) { if (!stopped.past) throw e; } finally { stopBudget(); }
    if (!found) found = namedIn(command, commands).map((entry) => ({ entry, unsure: 'the command is too long to be read, and its words stand in it: split it', shown: entry.command }));
    if (!found.length) continue;
    const { file } = tools.rowsFile(root, 'production-changes');
    const register = file && outsideLink(file, root) ? null : readGateRegister('production-changes', { root, now });
    const answers = found.map((run) => ({ run, cover: register ? coverOf(run.entry.target, register, now, tools) : { reasons: ['the register production-changes is a link to a file outside the project'] } }));
    const reasons = answers.flatMap(({ run, cover }) => [...(run.unsure ? [run.unsure] : []), ...(cover.reasons ?? [])]);
    if (reasons.length) {
      const what = [...new Set(found.map(({ entry }) => `${JSON.stringify(entry.command)} on ${entry.target}`))].slice(0, 5).join(', ');
      return { root, head: `this changes production, as this project has written it (${what}), and no agreed change covers it now.`, reasons: [...new Set(reasons)] };
    }
    covered.push({ root, runs: answers });
  }
  for (const { root, runs } of covered) {
    try {
      writeRuns({ tools, root, file: auditFile(tools.stateBase(root)), source: 'change-gate' }, input, runs.map(({ run, cover }) => ({ shown: run.shown, target: run.entry.target, row: cover.row })), now,
        ({ row }) => ({ changeId: row.id, authorisedBy: row.kind === 'emergency' ? null : row.approvedBy, ...(row.kind === 'emergency' ? { emergency: true, reason: String(row.reason).slice(0, 500) } : {}) }));
    } catch (e) {
      if (!(e instanceof NoRecord)) throw e;
      return { root, head: 'a change covers this command, but it cannot be recorded.', reasons: [e.message] };
    }
  }
  return null;
}

const { input, problem } = await readGateInput();
let projects = [];
let verdict = null;
try {
  projects = switchedOn(typeof input?.cwd === 'string' && input.cwd ? input.cwd : undefined).filter(({ root }) => emberdoorInitialised(root));
  if (projects.length) verdict = problem ? { root: projects[0].root, head: 'its input cannot be read, so it cannot tell whether this changes production.', reasons: [problem] } : await judge(input, projects);
} catch (e) {
  if (isHookEnd(e)) throw e;
  // The name of an error is safe to show, its message may repeat the command.
  verdict = { root: projects[0]?.root ?? path.resolve('.'), head: `the gate failed (${String(e?.name ?? 'Error').replace(/\W/g, '')}), which is a defect of the gate, so it cannot tell whether this changes production.`, reasons: [] };
}
if (verdict) answer(input ?? {}, verdict.root, verdict.head, verdict.reasons);
else noOpinion();
