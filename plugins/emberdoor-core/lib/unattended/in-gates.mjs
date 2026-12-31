/**
 * What the gates that already run do when nobody may be there (ROADMAP M136, decisions D51 and D81). There is no hook
 * of its own: guard-bash, guard-write and connector-gate load this file in a run with a name, and the first two also when
 * nobody is seen and the project set `askWhenNobodyPresent`. In a run connector-gate gets every other tool too (launch.mjs).
 *
 *   enterRun(input, { problem, tool })   a run with a name. Ends the hook with a refusal when the call must not be made;
 *                                        otherwise gives { wait(why), finish() }. Called before every switch of the gate:
 *                                        `enforcement: "off"` is a choice for sessions, not for a run
 *     finish()                           where the gate would let the call pass: uses the permission of a person, if this
 *                                        call has one, and allows it. A refusal of the gate itself always comes first
 *     wait(why)                          where the gate would ask: nobody can answer, so it is written down and refused
 *   whyAsk(command, { pwsh })            no name and no sign of a person: the text of a question, or null
 *
 * ORDER of enterRun: is that run under way, is its sheet still what the person accepted (or the run stops), is the call
 * one the sheet covers, does a permission for this run cover it. What cannot be classified waits.
 */
import process from 'node:process';
import { decide, gatePolicy, payloadCwd, recordMetric, toolInputOf, unreadableReason } from '../emberdoor.mjs';
import { answerTo } from '../decisions.mjs';
import { compileToolClasses } from '../outward-tools.mjs';
import { findClaims } from '../reserved-acts.mjs';
import { isHookEnd } from '../hook-end.mjs';
import { HELD_CLASSES, classifyCall, classifyShell, loadActions } from './classify.mjs';
import { inCi, presenceOf } from './presence.mjs';
import { fingerprint, requestItem, sameCall } from './requests.mjs';
import { readSheet } from './sheet.mjs';
import { beat, granted, hold, ledger, readRun, sign, spend, updateRun, usedBy } from './store.mjs';

const strings = (v) => (typeof v === 'string' ? [v] : v !== null && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const refuse = (reason) => decide('PreToolUse', 'deny', `Emberdoor: ${reason}`);
const DRAFT = 'It stays a draft, awaiting a professional: write what was found and leave the statement to the person who may make it. ';

/** Why this run may not go on, or null: the sheet and the files it names must be what the person accepted. */
function changed(root, record) {
  const now = readSheet(root, record.sheet.name);
  if (now.digest === record.digest) return null;
  if (now.problems) return `its sheet, or a file it names, can no longer be used (${now.problems[0]})`;
  const before = new Map((record.pinned ?? []).map((f) => [f.path, f.sha256]));
  const other = now.pinned.find((f) => before.get(f.path) !== f.sha256)?.path ?? [...before.keys()].find((p) => !now.pinned.some((f) => f.path === p));
  return other ? `${other} changed after a person accepted the sheet` : 'the sheet changed after a person accepted it';
}

/** The reserved acts a call would perform, or claim to have performed. */
function regulatedIn(call, sheet) {
  const text = strings(call).join('\n');
  return [...new Set([...findClaims(text).map((c) => c.act), ...(sheet.regulated ?? []).filter((r) => text.includes(r.path)).map((r) => r.act)])];
}

/** { wait: { cls, why, more } }, { permission: { action, answer, hash } }, or null for a call the sheet covers. */
function judge(tool, call, { root, cfg, record }) {
  const { sheet, run } = record;
  const data = loadActions();
  if (Object.hasOwn(data.writeTools, tool)) {
    const [claim] = findClaims(strings(call).join('\n'));
    if (claim) return { wait: { cls: 'regulated', why: `the text says "${claim.phrase}", which only a professional may state (${claim.act})`, more: DRAFT } };
  }
  const kind = classifyCall({ tool, input: call, root, overrides: compileToolClasses(cfg.connectors?.toolClasses), writes: sheet.writes });
  if (kind.class === 'local') return null;
  if (kind.class === 'unknown' && data.shellTools.includes(tool) && (sheet.commands ?? []).includes(call.command)) return null;
  const wait = (why, more) => ({ wait: { cls: kind.class === 'unknown' ? 'not known' : kind.class, why, more } });
  const action = (sheet.actions ?? []).find((a) => sameCall(a, tool, call));
  if (!action) return wait(kind.why);
  const hash = fingerprint(run, action);
  if (inCi()) return wait('this is a CI job. A permission is for one time, and a job that starts from a fresh or a restored folder cannot keep that');
  const answer = answerTo(root, requestItem(run, sheet, action, root));
  if (usedBy(root, run, hash)) return wait('the permission for it was for one time, and it was used');
  if (answer?.choice !== 'allow') return wait(kind.why, granted(root, run, hash) ? 'A permission is on this computer, and the answer it belongs to does not hold any more. ' : '');
  const acts = regulatedIn(call, sheet).filter((a) => a !== action.regulated);
  if (acts.length) return { wait: { cls: 'regulated', why: `it is part of a reserved act (${acts.join(', ')}) that the permission does not name`, more: DRAFT } };
  return { permission: { action, answer, hash, cls: HELD_CLASSES.includes(kind.class) ? kind.class : 'outward' } };
}

/**
 * The answer that run-proof.mjs waits for, in the same moment, before it lets this call go on. It is written when the gate
 * has given its own answer: one that is stopped by its time limit, or that crashes, leaves none.
 */
function signAtTheEnd(root, run, call) {
  let crashed = false;
  for (const event of ['uncaughtException', 'unhandledRejection']) process.prependListener(event, (e) => { crashed ||= !isHookEnd(e); });
  // Nothing may fail here: it would change the exit code, which is the answer.
  process.on('exit', (code) => { try { if (!crashed && (code === 0 || code === 2)) sign(root, run, call); } catch { /* no sign: the call is refused */ } });
}

export function enterRun(input, { problem = null, tool = input.tool_name } = {}) {
  const policy = gatePolicy(payloadCwd(input));
  const { run } = presenceOf();
  if (!policy) refuse('this session says it is a run with nobody present, and this folder has no Emberdoor project that could hold the run.');
  const { root, cfg } = policy;
  const record = run && readRun(root, run);
  if (!record || record.endedAt) refuse('this session says it is a run with nobody present, and no run of that name is under way in this project on this computer. Nothing is done in its name.');
  if (input.tool_use_id) signAtTheEnd(root, run, String(input.tool_use_id));
  if (record.stopped) refuse(`this run was stopped: ${record.stopped}. Nothing more is done in it.`);
  const call = toolInputOf(input);
  if (problem || typeof tool !== 'string' || !call) decide('PreToolUse', 'deny', unreadableReason('unattended', problem ?? 'tool_name or tool_input is missing', input));
  const why = changed(root, record);
  if (why) {
    updateRun(root, { ...record, stopped: why });
    refuse(`${why}, so this run stops here. A person reads the sheet and accepts it again.`);
  }
  beat(root, run);
  const waits = ({ cls, why: reason, more = '' }) => {
    const id = hold(root, { run, session: input.session_id, tool, input: call, cls, why: reason });
    recordMetric(root, { kind: 'gate_blocked', gate: 'unattended', tool: tool.slice(0, 200) });
    refuse(`nobody is present to confirm this, so it was not done. It is ${cls}: ${reason}. ${more}It waits for a person as ${id} (\`emberdoor decisions\`). Do not try another way to do it: go on with the rest of the work, and say in your report that it waits.`);
  };
  const { wait, permission } = judge(tool, call, { root, cfg, record }) ?? {};
  if (wait) waits(wait);
  return {
    wait: (reason) => waits({ cls: 'a question of another gate', why: reason }),
    finish() {
      if (!permission) return;
      const { action, answer, hash, cls } = permission;
      if (!spend(root, run, hash)) waits({ cls, why: 'the permission for it was for one time, and it was used' });
      const row = {
        agent: input.agent_type ?? 'main', sessionId: input.session_id ?? null, class: cls, tool, action: action.howMuch, target: action.toWhom, source: 'unattended', phase: 'pre',
        outcome: 'let-through', run, toolUseId: input.tool_use_id ?? null, preAuthorisation: { decision: answer.id, by: answer.by, at: answer.at, sha256: hash },
      };
      // Written before the answer. When it cannot be, the action is not done, and the permission is gone.
      try { ledger(root, row); } catch { waits({ cls, why: 'the ledger of actions cannot be written, so there would be no record of it. The permission is used up' }); }
      decide('PreToolUse', 'allow', `Emberdoor: ${answer.by} allowed this one action for run ${run} (${answer.id}). The permission is now used.`);
    },
  };
}

const ASKED = 'Claude Code does not say that a person is here, so this is asked before it is done. With nobody to answer, Claude Code refuses it.\n'
  + 'To go on: a person answers yes, or runs it in a terminal of their own. For work with nobody present, a person puts it in a run sheet and allows it for one run '
  + '(https://emberdoor.federicocalo.dev/en/how-to/leave-a-run-unattended/). '
  + 'This project asks because `askWhenNobodyPresent` is true in its Emberdoor configuration, which a person edits. Do not look for another way to do it.';
export function whyAsk(command, { pwsh = false } = {}) {
  const { class: cls, why } = classifyShell(command, { pwsh, away: true });
  return HELD_CLASSES.includes(cls) ? `This command is ${cls}: ${why}. ${ASKED}` : null;
}
export function whyAskText(content) {
  const [claim] = findClaims(content);
  return claim ? `Emberdoor gate \`unattended\`: the text says "${claim.phrase}", which only a professional may state (${claim.act}). ${ASKED}` : null;
}
