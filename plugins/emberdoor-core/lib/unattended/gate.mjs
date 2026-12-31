/**
 * What happens to a tool call when nobody is there to answer (ROADMAP M136, decisions D51 and D81).
 *
 *   judge(input, { env, cfg, root })   { answer: 'none' | 'deny' | 'allow', reason? }: what hooks/unattended-gate.mjs says
 *   leftToUnattendedGate(input, root)  true when a person allowed exactly this call for exactly this run. For a gate that
 *                                      would ask: it stays silent and lets the unattended gate decide, which spends the
 *                                      permission, or refuses when it was spent
 *   touchesRecords(tool, input)        does this call write where permissions and runs are recorded?
 *   recordOutcome(input, env, root)    after the call: how the allowed action ended, in the ledger
 *
 * ORDER. A write to the record of decisions is refused whoever is present. With a person present nothing else
 * happens here. With nobody present an action that is outward, irreversible, paid or regulated needs a
 * permission; without one it is written down for a person and refused. In a run started from a sheet whatever
 * cannot be classified is treated the same way, unless the sheet lists that whole command.
 */
import path from 'node:path';
import { compileToolClasses } from '../outward-tools.mjs';
import { answerTo } from '../decisions.mjs';
import { findClaims } from '../reserved-acts.mjs';
import { startedCommands } from '../heredoc-data.mjs';
import { HELD_CLASSES, classifyCall, loadActions } from './classify.mjs';
import { presenceOf } from './presence.mjs';
import { fingerprint, requestItem, sameCall } from './requests.mjs';
import { beat, hold, ledger, readRun, spend, usedBy } from './store.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** In a command, where a folder may have been entered before: the name of the record anywhere. */
const NAMED = /decisions\.jsonl|\.(?:emberdoor|foundry)[\\/]+unattended\b/i;
/** A value that is itself the path of a record. */
const IS_PATH = /(?:^|[\\/])\.(?:emberdoor|foundry)[\\/]+(?:decisions\.jsonl$|unattended(?:[\\/]|$))/i;
const SEES = /^(?:(?:cat|head|tail|wc|grep|egrep|fgrep|ls|jq|stat|diff|shasum|sha256sum|cd)|git (?:diff|log|show|status|add|commit))(?: |$)/;

const strings = (v) => (typeof v === 'string' ? [v] : isObject(v) || Array.isArray(v) ? Object.values(v).flatMap(strings) : []);
/** `a/./b` and `a/x/../b` are `a/b`; on a disk that ignores the case of letters, so does the expression. */
const isRecord = (file) => IS_PATH.test(path.normalize(file));

export function touchesRecords(tool, input) {
  const { shellTools, writeTools, localTools } = loadActions();
  if (Object.hasOwn(writeTools, tool)) return isRecord(String(input[writeTools[tool]] ?? ''));
  if (shellTools.includes(tool)) {
    const command = String(input.command ?? '');
    if (!NAMED.test(command)) return false;
    const started = tool === 'PowerShell' ? null : startedCommands(command);
    return !started || started.some((c) => c.toFile || !SEES.test(c.words.join(' ')));
  }
  if (localTools.includes(tool) || (tool.startsWith('mcp__') && classifyCall({ tool }).class === 'local')) return false;
  // Another tool may write files too: a value that is the path of a record is enough.
  return strings(input).some((s) => s.length < 4096 && isRecord(s.trim()));
}

const RECORDS_REASON = 'Emberdoor: decisions and permissions are recorded only by a person, with `emberdoor decide` in a terminal of their own, and the record of a run only by Emberdoor. No tool may write there, whoever is present. Ask the person.';
const DRAFT = 'It stays a draft, awaiting a professional: write what was found and leave the statement to the person who may make it.';

/** The action of the sheet this call is, with the answer of a person that holds for it; or null. */
function permission(tool, input, record, root) {
  const action = (record.sheet.actions ?? []).find((a) => sameCall(a, tool, input));
  if (!action) return null;
  const answer = answerTo(root, requestItem(record.run, record.sheet, action, root));
  return answer?.choice === 'allow' ? { action, answer } : null;
}

const recordOf = (env, root) => { const { run } = presenceOf(env); return run && readRun(root, run); };

export function leftToUnattendedGate(input, root, env = process.env) {
  const record = recordOf(env, root);
  return Boolean(record && !record.endedAt && isObject(input.tool_input) && permission(input.tool_name, input.tool_input, record, root));
}

/** The reserved acts a call would perform, or claim to have performed. */
function regulatedIn(input, record) {
  const text = strings(input).join('\n');
  const named = (record?.sheet.regulated ?? []).filter((r) => text.includes(r.path)).map((r) => r.act);
  return [...new Set([...findClaims(text).map((c) => c.act), ...named])];
}

export function judge(input, { env = process.env, cfg = {}, root }) {
  const { tool_name: tool } = input;
  const call = isObject(input.tool_input) ? input.tool_input : {};
  if (touchesRecords(tool, call)) return { answer: 'deny', reason: RECORDS_REASON };
  const here = presenceOf(env);
  if (here.state === 'attended') return { answer: 'none' };
  // `enforcement: "off"` is a choice for sessions. A run that was started as one with nobody present is always held to its sheet.
  if (here.state === 'unknown' && cfg.enforcement === 'off') return { answer: 'none' };
  const record = here.run && readRun(root, here.run);
  if (here.state === 'declared' && (!record || record.endedAt)) {
    return { answer: 'deny', reason: 'Emberdoor: this session says it is a run with nobody present, and no run of that name is under way in this project. Nothing is done in its name.' };
  }
  if (record) beat(root, here.run);

  const kind = classifyCall({ tool, input: call, root, overrides: compileToolClasses(cfg.connectors?.toolClasses) });
  const writes = Object.hasOwn(loadActions().writeTools, tool);
  const wait = (cls, why, more = '') => {
    const id = hold(root, { run: here.run, session: input.session_id, tool, input: call, cls, why });
    return { answer: 'deny', reason: `Emberdoor: nobody is present to confirm this, so it was not done. It is ${cls}: ${why}. ${more}It waits for a person as ${id} (\`emberdoor decisions\`). Do not try another way to do it: go on with the rest of the work, and say in your report that it waits.` };
  };

  if (writes) {
    const claims = findClaims(strings(call).join('\n'));
    if (claims.length) return wait('regulated', `the text says "${claims[0].phrase}", which only a professional may state (${claims[0].act})`, `${DRAFT} `);
  }
  const listed = record && loadActions().shellTools.includes(tool) && (record.sheet.commands ?? []).includes(call.command);
  if (kind.class === 'local' || (kind.class === 'unknown' && listed)) return { answer: 'none' };
  // Outside a run with a sheet the shell gate has already judged what this one cannot name.
  if (kind.class === 'unknown' && !record && !writes) return { answer: 'none' };

  const allowed = record && permission(tool, call, record, root);
  if (!allowed) return wait(kind.class === 'unknown' ? 'not known' : kind.class, kind.why);
  const acts = regulatedIn(call, record).filter((a) => a !== allowed.action.regulated);
  if (acts.length) return wait('regulated', `it is part of a reserved act (${acts.join(', ')}) that the permission does not name`, `${DRAFT} `);
  const hash = fingerprint(here.run, allowed.action);
  const row = { by: allowed.answer.by, decision: allowed.answer.id, decidedAt: allowed.answer.at, toolUseId: input.tool_use_id ?? null };
  if (!spend(root, here.run, hash, row)) return wait(kind.class, 'the permission for it was for one time, and it was used');
  ledger(root, {
    agent: input.agent_type ?? 'main', sessionId: input.session_id ?? null, class: HELD_CLASSES.includes(kind.class) ? kind.class : 'outward', tool,
    action: allowed.action.howMuch, target: allowed.action.toWhom, source: 'unattended-gate', phase: 'pre', outcome: 'let-through', run: here.run, toolUseId: row.toolUseId, preAuthorisation: { decision: row.decision, by: row.by, at: row.decidedAt, sha256: hash },
  });
  return { answer: 'allow', reason: `Emberdoor: ${allowed.answer.by} allowed this one action for run ${here.run} (${allowed.answer.id}). The permission is now used.` };
}

export function recordOutcome(input, env, root) {
  const record = recordOf(env, root);
  if (!record || record.endedAt) return;
  beat(root, record.run);
  const call = isObject(input.tool_input) ? input.tool_input : {};
  const action = (record.sheet.actions ?? []).find((a) => sameCall(a, input.tool_name, call));
  const spent = action && usedBy(root, record.run, fingerprint(record.run, action));
  if (!spent || spent.toolUseId !== (input.tool_use_id ?? null)) return;
  const failed = input.hook_event_name === 'PostToolUseFailure' || input.tool_response?.is_error === true || input.tool_response?.isError === true;
  ledger(root, {
    agent: input.agent_type ?? 'main', sessionId: input.session_id ?? null, tool: input.tool_name, action: action.howMuch, target: action.toWhom,
    source: 'unattended-gate', phase: 'post', outcome: failed ? 'failed' : 'performed', run: record.run, toolUseId: spent.toolUseId, preAuthorisation: { decision: spent.decision, by: spent.by, at: spent.decidedAt },
  });
}
