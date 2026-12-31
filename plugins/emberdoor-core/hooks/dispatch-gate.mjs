#!/usr/bin/env node
/**
 * PreToolUse(Agent | Task | SendMessage) — before a subagent is sent out, or started again by a message (ROADMAP
 * M101, decisions D68 and D69).
 *
 * Contract:
 *  1. `fan-out-overlap`. A dispatch whose prompt declares a write set (`Writes: a, b`, see
 *     lib/orchestration/write-sets.mjs) that meets the one of a subagent still running is refused, naming
 *     the files. `orchestration.overlap: "warn"` lets it go and says so; `"off"` does not look.
 *     When it is not known whether the other one can still write (lib/orchestration/claims.mjs says when), the
 *     person is asked instead. Without a person to answer, Claude Code takes a question as a no.
 *     Two dispatches of one message are judged in the order they were recorded: the first goes.
 *  2. A dispatch that declares nothing gets no opinion: what it will write is not known here. A part of a
 *     declaration that names no path, a journal line that cannot be read and a session without ids are said.
 *  3. `context-checkpoint`. When the context of the sender is over `orchestration.contextPressure.at`
 *     and no handoff was written since, the dispatch is refused until one is. `"advised"` says so
 *     only. When the runtime names no context window, nothing is measured and nothing refused; when it does
 *     and the transcript cannot be read, that is said.
 *  4. Silent before `emberdoor init` and under `enforcement: "off"`. `enforcement: "warn"` turns both
 *     refusals into a note. An unexpired override of the gate's id lets the dispatch go.
 *  5. An input that cannot be read is refused once the gate is on (fail closed).
 *  6. The journal is kept where the state folder is, in the main checkout if that has one. None is created.
 *  7. A message to a subagent that is over starts it again: it is judged as in 1, with the files its dispatch declared
 *     and those the message declares. A message that declares files is judged also when the subagent is at work. It
 *     may be named by its id or by the name of its dispatch. Once the session has claims, a name two were given is a
 *     question, and one nobody was given a note: it may be another session, which is not looked at. A call with no
 *     message starts nobody. Those and all others get no opinion, and 3 does not apply to messages.
 *  8. The journal of claims holds the declared paths, ids, times and the names given to subagents: no other text.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  addContext, emberdoorInitialised, failClosed, failClosedOnCrash, gatePolicy, noOpinion, oneLine, payloadCwd, paths, policyOverride, projectRoot,
  readGateInput, recordMetric, setGateCwd, toolInputOf, decide,
} from '../lib/emberdoor.mjs';
import { sessionDirName } from '../lib/read-ledger.mjs';
import { readInside, safeAppend } from '../lib/safe-write.mjs';
import { conflictsOf, journalLine, parseJournal, sessionOf } from '../lib/orchestration/claims.mjs';
import { expandHome } from '../lib/orchestration/run.mjs';
import { orchestrationSettings } from '../lib/orchestration/settings.mjs';
import { mainCheckout } from '../lib/orchestration/stops.mjs';
import { currentRun, pressureOf, stateHome, windowOf } from '../lib/orchestration/watch.mjs';
import { declaredWrites } from '../lib/orchestration/write-sets.mjs';

const GATE = 'dispatch-gate';
const OVERLAP = { id: 'fan-out-overlap' };
const PRESSURE = { id: 'context-checkpoint' };
const SHOWN = 8;

failClosedOnCrash(GATE);
const { input, problem } = await readGateInput();
const cwd = payloadCwd(input);
setGateCwd(cwd);
const policy = gatePolicy(cwd) ?? gatePolicy(stateHome(cwd)); // an isolated subagent may have no state folder of its own
if (!policy || policy.cfg.enforcement === 'off') noOpinion();
const log = policy.root;
if (problem) failClosed(policy.root, GATE, problem, input);
const call = toolInputOf(input);
const isMessage = input.tool_name === 'SendMessage';
if (!call || (!isMessage && typeof call.prompt !== 'string')) failClosed(policy.root, GATE, 'tool_input.prompt is missing', input);

const settings = orchestrationSettings(policy.cfg);
const soft = policy.cfg.enforcement === 'warn';
const notes = [];

/** Refuse, ask, note or let go, by the setting and the override of the rule. */
function answer(rule, refuses, reason, { unsure = false } = {}) {
  const override = policyOverride(policy, rule.id);
  if (override) { recordMetric(log, { kind: 'gate_override_used', gate: rule.id, reason: override.reason }); return; }
  if (refuses && !soft && unsure) {
    recordMetric(log, { kind: 'gate_escalated', gate: rule.id });
    decide('PreToolUse', 'ask', [`Emberdoor gate \`${rule.id}\`: ${reason}`, ...notes].join('\n\n'));
  }
  if (refuses && !soft) {
    recordMetric(log, { kind: 'gate_blocked', gate: rule.id });
    decide('PreToolUse', 'deny', `Emberdoor gate \`${rule.id}\`: ${reason}`);
  }
  recordMetric(log, { kind: 'gate_warned', gate: rule.id });
  notes.push(`Emberdoor (\`${rule.id}\`, a warning): ${reason}`);
}

// 1. The context of the sender.
const { at, checkpoint } = settings.contextPressure;
if (checkpoint !== 'off' && !isMessage) {
  const run = currentRun(policy.root, input);
  if (!run && windowOf(input)) notes.push(`Emberdoor (\`${PRESSURE.id}\`): how full the context is could not be measured, because the transcript of this run cannot be read.`);
  const pressure = pressureOf(run, windowOf(input), at);
  if (pressure.under && !pressure.checkpointed) {
    answer(PRESSURE, checkpoint === 'required',
      `the context is ${Math.round(pressure.share * 100)}% full, and what this run has done is not written down since it passed ${Math.round(at * 100)}%.\n`
      + 'Write a `handoff.v2` with `blackboard_write` first (status `partial` or `in-progress`): what is done, where it is, what is left. Then send the subagent out again.');
  }
}

// 2. The write sets of the subagents still running.
const session = sessionDirName(input.session_id);
/** Where the claims of the session are kept: `{ main, root, journal, name }`, or null when nothing is initialised. */
function journalPlace() {
  const main = mainCheckout(projectRoot(cwd));
  const root = [main, mainCheckout(policy.root), policy.root].find(emberdoorInitialised);
  const journal = path.join(paths(root).scratch, session, 'dispatches.jsonl');
  return { main, root, journal, name: path.relative(root, journal).split(path.sep).join('/') };
}
/** The person who leads the session, not a subagent. */
const LEAD = 'main';
/** The dispatch a message is about, `{ origin, agent, paths, unread }`, or `{ unclear, twice, paths, unread }`, or null: 7. */
function startedAgain() {
  const to = String(call.to ?? call.recipient ?? '');
  const message = call.message ?? call.content ?? '';
  if (!session || !to || to === LEAD || message === '') return null;
  const { root, journal, name } = journalPlace();
  if (!fs.existsSync(journal)) return null;
  let text = null;
  try { text = readInside(root, journal); } catch { /* said below */ }
  if (text === null) failClosed(policy.root, GATE, `${name} cannot be read: put a regular file there or remove it`, input);
  const { claims, names } = parseJournal(text);
  const { callsOf, stateOf } = sessionOf({ transcriptPath: input.transcript_path, silentMinutes: settings.silentMinutes, claims, names });
  const calls = callsOf(to);
  if (calls.length !== 1) return claims.length ? { unclear: oneLine(to).slice(0, 80), twice: calls.length, paths: [], unread: [] } : null;
  const [origin] = calls;
  const own = claims.filter((c) => c.answer !== 'refused' && (c.id === origin || c.again === origin));
  const more = declaredWrites(String(message));
  if (!more?.paths.length && !more?.unread.length && (!own.length || stateOf(own.at(-1)).state === 'running')) return null;
  return { origin, agent: own[0]?.agent ?? to, paths: [...new Set([...own.flatMap((c) => c.writes), ...(more?.paths ?? [])])], unread: more?.unread ?? [] };
}
const declared = settings.overlap === 'off' ? null : isMessage ? startedAgain() : declaredWrites(call.prompt);
const id = typeof input.tool_use_id === 'string' && input.tool_use_id ? input.tool_use_id : null;
const append = (entry) => {
  const { root, journal, name } = journalPlace();
  try { safeAppend(root, journal, journalLine(entry)); } catch { failClosed(policy.root, GATE, `${name} cannot be written: put a regular file there or remove it`, input); }
};
if (declared?.twice) {
  answer(OVERLAP, settings.overlap === 'refuse', `nobody can tell which subagent "${declared.unclear}" is: ${declared.twice} were sent out with that name. It may start again on files another subagent was given since.\nLet the message go only if you know that it is not so. Otherwise address the subagent by its id.`, { unsure: true });
}
if (!isMessage && settings.overlap !== 'off' && session && id && typeof call.name === 'string' && call.name) append({ call: id, name: call.name.slice(0, 200) });
const say = (text) => notes.push(`Emberdoor (\`${OVERLAP.id}\`): ${text}`);
if (declared?.unclear && !declared.twice) say(`no subagent of this session is known as "${declared.unclear}", so its files were not compared. If it is one, address it by its id.`);
if (declared?.unread.length) say(`these parts of the \`Writes:\` line were not understood and are not compared: ${declared.unread.slice(0, SHOWN).map((u) => oneLine(u).slice(0, 120)).join('; ')}. Name files and folders, separated by commas, one with a space in backticks.`);
if (declared?.paths.length && !(session && id)) say('the write set of this subagent was not compared with the others: the input has no session id or no call id.');
if (declared?.paths.length && session && id) {
  const { main, root, journal, name } = journalPlace();
  let offset = 0;
  try { offset = fs.statSync(expandHome(input.transcript_path)).size; } catch { say('the transcript of this session cannot be read, so which subagents are over is not known: one that did not appear counts as running for two minutes only.'); }
  append({
    id, ...(isMessage && { again: declared.origin }), agent: isMessage ? declared.agent : oneLine(call.subagent_type ?? 'general-purpose').slice(0, 80), by: input.agent_id ?? null, writes: declared.paths,
    policy: settings.overlap === 'refuse' && !soft && !policyOverride(policy, OVERLAP.id) ? 'refuse' : 'warn', at: Date.now(), offset,
  });
  let text = null;
  try { text = readInside(root, journal); } catch { /* said below */ }
  if (text === null) failClosed(policy.root, GATE, `${name} cannot be read: put a regular file there or remove it`, input);
  const { claims, damaged } = parseJournal(text);
  if (!claims.some((c) => c.id === id)) throw new Error('the claim was not recorded');
  if (damaged) say(`${damaged} line(s) of ${name} cannot be read. What they held is not compared.`);
  const found = conflictsOf(claims, id, { ...sessionOf({ transcriptPath: input.transcript_path, silentMinutes: settings.silentMinutes, claims }), roots: [cwd, main, root].filter(Boolean) });
  const unsure = found.length > 0 && found.every((x) => x.state === 'unsure');
  const refuses = settings.overlap === 'refuse' && !soft && !policyOverride(policy, OVERLAP.id);
  append({ id, answer: found.length && refuses ? (unsure ? 'ask' : 'refused') : 'go' });
  if (found.length) {
    const who = isMessage ? 'the subagent this message is sent to' : 'this subagent';
    const lines = found.flatMap(({ claim, pairs, why }) => pairs.map(([mine, theirs]) => `- ${oneLine(mine)}${mine === theirs ? '' : ` meets ${oneLine(theirs)}`}, given to ${oneLine(claim.agent)}${why ? ` (${why})` : ''}`));
    const list = `${lines.slice(0, SHOWN).join('\n')}${lines.length > SHOWN ? `\n- and ${lines.length - SHOWN} more` : ''}\n`;
    answer(OVERLAP, settings.overlap === 'refuse', unsure
      ? `${who} would write files that another one was given, and it is not known whether that one can still write them:\n${list}Let it go only if you know that the other one is over. Otherwise wait for it, or give this one other files.`
      : `${who} would write files that another one, still running, was given:\n${list}${isMessage ? 'Send the message after the other has ended.' : 'Give each its own files, or send this one out after the other has ended.'}`, { unsure });
  }
}

if (!notes.length) noOpinion();
addContext('PreToolUse', notes.join('\n\n'));
