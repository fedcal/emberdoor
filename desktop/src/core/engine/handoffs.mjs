/**
 * What agents handed over in a task, for a page: the answer of the plugin's program (interface 3.12 of
 * docs/requirements/app-tasks-interfaces.md) made into a list and one open document.
 *
 *   readTrace(ended, key)     what the program printed, checked again: a trace, or `{ state: 'not-read', reason }`
 *   pageOf(trace, { file })   `{ state, passages, unverified, returned, unread, paper }`, the newest first
 *
 * A passage is there only when the program found its file valid. One that is not is in `unverified`, with why and without its
 * text. `paper` is the file that was asked for, or the newest, as `read` or `refused` with a reason. What the record does not
 * say is null, and the page says that it is not known.
 */
import { visible } from '../plain.mjs';
import { isObject } from './events.mjs';

const SCHEMAS = Object.freeze(['handoff.v1', 'handoff.v2', 'handoff.v3']);
const WITH_TASK = 'handoff.v3';
const GROUPS = Object.freeze({ 'not-a-key': 'key', 'other-spelling': 'key', 'no-repository': 'repository', 'checkout-not-known': 'repository', 'not-initialised': 'no-state', 'place-not-read': 'folder' });
/** The reader refuses a link with these words (lib/safe-write.mjs of the plugin). The test asks the real one. */
const LINK = /\bis a link\b/;

export const notRead = (reason) => Object.freeze({ state: 'not-read', reason });
export const keyOf = (taskId) => taskId.slice(taskId.lastIndexOf('#') + 1);

/* ---------- The answer of the program ---------- */
const isText = (value) => typeof value === 'string';
const isTexts = (value) => Array.isArray(value) && value.every(isText);
const isMissingOr = (isRight) => (value) => value === undefined || value === null || isRight(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

/** A file in a folder of this task, under any state folder of the project. It is a name to look for, and nobody opens it. */
function isFileOf(file, key) {
  const parts = isText(file) ? file.split('/') : [];
  const [name, task, tasks, board] = parts.toReversed();
  return parts.length > 4 && parts.every((part) => part !== '' && part !== '..' && !part.includes('\\')) && board === 'blackboard' && tasks === 'tasks' && task === key && /^\d{4,9}\.json$/i.test(name);
}
const isEntry = (key) => (one) => isObject(one) && isFileOf(one.file, key) && typeof one.valid === 'boolean' && isTexts(one.why);
const isStop = (one) => isObject(one) && isText(one.gate) && isText(one.what) && isText(one.at) && [one.by, one.wave].every(isMissingOr(isText)) && isMissingOr(isTexts)(one.why);
const isTrace = (trace, key) => Array.isArray(trace.handoffs) && trace.handoffs.every(isEntry(key)) && Array.isArray(trace.stops) && trace.stops.every(isStop) && isCount(trace.unreadLines);

/** The program has checked the contract. What the page reads is checked here once more, so that it never draws what is not there. */
const NEEDS = Object.freeze({ producedBy: isText, wave: isText, status: isText, summary: isText, artifacts: (value) => Array.isArray(value) && value.every((one) => isText(one?.path)) });
const MAY = Object.freeze({ to: isTexts, cc: isTexts, requestedAction: isText, expectedOutput: isText, assumptions: isTexts, openQuestions: isTexts, blockedBy: isTexts, inReplyTo: isText, run: isText, round: isCount });
const isHandoff = (doc, key) => isObject(doc) && SCHEMAS.includes(doc.schema) && (doc.schema !== WITH_TASK || doc.task === key)
  && Object.entries(NEEDS).every(([name, isRight]) => isRight(doc[name])) && Object.entries(MAY).every(([name, isRight]) => isMissingOr(isRight)(doc[name]));

/** `ended` is how the program ended, as runProgram says it. */
export function readTrace({ code, stdout, reason }, key) {
  if (reason === 'timeout') return notRead('late');
  let answer = null;
  try { answer = JSON.parse(stdout); } catch { /* It is no answer: the check below says so. */ }
  const trace = answer?.format === 1 ? answer.trace : null;
  if (code === 2 && trace?.state === 'not-read') return notRead(LINK.test(trace.say) ? 'link' : Object.hasOwn(GROUPS, trace.reason) ? GROUPS[trace.reason] : 'answer');
  if (code !== 0 || trace?.state !== 'read' || !isTrace(trace, key)) return notRead('answer');
  const handoffs = trace.handoffs.map((one) => (one.valid && isHandoff(one.handoff, key) ? one : { file: one.file, valid: false, why: one.why }));
  return Object.freeze({ state: 'read', handoffs, stops: trace.stops, unread: trace.unreadLines });
}

/* ---------- The page ---------- */
/** A text of several lines, each with a mark for what is not seen. */
const written = (text) => text.split(/\r\n?|\n/).map(visible).join('\n');
const textOf = (value) => (isText(value) && value.trim() !== '' ? written(value) : null);
const textsOf = (value) => (Array.isArray(value) ? value.map(written) : null);
const numberOf = (file) => Number.parseInt(file.split('/').at(-1), 10);
const lastOf = (name) => name.split('/').filter(Boolean).at(-1) ?? name;

/** It has no title of its own: it is called by the first file that it hands over, and `more` counts the others. */
function passageOf({ file, handoff }) {
  const paths = handoff.artifacts.map(({ path }) => visible(path));
  return { file, number: numberOf(file), from: visible(handoff.producedBy), to: (handoff.to ?? []).map(visible), title: lastOf(paths[0] ?? ''), more: Math.max(0, paths.length - 1), round: handoff.round ?? null };
}
const unverifiedOf = ({ file, why }) => ({ file, number: numberOf(file), reason: why.some((one) => LINK.test(one)) ? 'link' : 'changed', why: why.map(visible) });

/** The same work: from the same one, to the same ones, in the same phase. Each time it is handed over is a round. */
const workOf = ({ producedBy, wave, to = [] }) => JSON.stringify([producedBy, wave, [...new Set(to)].toSorted()]);
function roundsOf(valid, { handoff }) {
  const none = { newer: null, older: null };
  if (!handoff.round) return none;
  const others = valid.filter((one) => one.handoff.round && workOf(one.handoff) === workOf(handoff)).toSorted((a, b) => a.handoff.round - b.handoff.round);
  const shown = (one) => (one ? { file: one.file, round: one.handoff.round } : null);
  return { newer: shown(others.findLast((one) => one.handoff.round > handoff.round)), older: shown(others.findLast((one) => one.handoff.round < handoff.round)) };
}

function paperOf(valid, one) {
  const { schema, wave, status, artifacts, summary, requestedAction, expectedOutput, assumptions, openQuestions, blockedBy, inReplyTo, run, cc } = one.handoff;
  return {
    state: 'read', ...passageOf(one), ...roundsOf(valid, one), before: schema !== WITH_TASK, wave: visible(wave), status, run: textOf(run), cc: (cc ?? []).map(visible),
    gives: written(summary), artifacts: artifacts.map(({ path }) => visible(path)), asks: textOf(requestedAction), wants: textOf(expectedOutput),
    assumed: textsOf(assumptions), questions: textsOf(openQuestions) ?? [], blockedBy: textsOf(blockedBy) ?? [], answers: textOf(inReplyTo),
  };
}

function opened(valid, unverified, file) {
  if (!file) return valid.length > 0 ? paperOf(valid, valid.at(-1)) : null;
  const one = valid.find((other) => other.file === file);
  if (one) return paperOf(valid, one);
  const { reason, why } = unverified.find((other) => other.file === file) ?? { reason: 'gone', why: [] };
  return { state: 'refused', file, reason, why };
}

/* ---------- What was sent back ---------- */
const PARTS = Object.freeze([...Object.keys(NEEDS), ...Object.keys(MAY), 'schema', 'task']);
const NAMED = /^#\/([A-Za-z]+)|property "([A-Za-z]+)"/;
/** The parts of a handoff that these reasons name. */
const partsIn = (why) => [...new Set(why.map((one) => NAMED.exec(one)?.slice(1).find(Boolean)))].filter((one) => PARTS.includes(one));

const kindOf = (gate) => (gate.startsWith('secret:') ? 'credential' : { 'handoff-contract': 'form', 'handoff-link': 'link' }[gate] ?? 'other');
/** The record writes `none` where nobody was named and `other` for what is no name. */
const known = (name) => (['none', 'other', undefined, null].includes(name) ? null : visible(name));

/** Who wrote it tries once more; at the second time, and where trying again changes nothing, a person decides. */
function nextOf({ by, wave, kind, times }, valid) {
  if (by !== null && valid.some(({ handoff }) => handoff.producedBy === by && handoff.wave === wave)) return 'both';
  return times > 1 || kind === 'link' || kind === 'other' ? 'person' : 'again';
}

function returnedOf(stops, valid) {
  const groups = Map.groupBy(stops.filter(({ what }) => what === 'handoff'), ({ by, wave }) => JSON.stringify([by, wave]));
  return [...groups.values()].map((all) => {
    const { by, wave, gate, why = [] } = all.at(-1);
    const one = { by: known(by), wave: known(wave), kind: kindOf(gate), times: all.length };
    return { ...one, parts: partsIn(why), why: why.map(visible), next: nextOf(one, valid), moments: all.map((each) => ({ at: Number.isNaN(Date.parse(each.at)) ? null : each.at, kind: kindOf(each.gate), parts: partsIn(each.why ?? []) })) };
  });
}

export function pageOf(trace, { file = null } = {}) {
  if (trace.state !== 'read') return { state: trace.state, reason: trace.reason };
  const valid = trace.handoffs.filter((one) => one.valid);
  const unverified = trace.handoffs.filter((one) => !one.valid).map(unverifiedOf);
  return { state: 'read', passages: valid.map(passageOf).toReversed(), unverified: unverified.toReversed(), returned: returnedOf(trace.stops, valid), unread: trace.unread, paper: opened(valid, unverified, file) };
}

/* ---------- What a worker does now ---------- */
const DOING = Object.freeze({ writes: ['Edit', 'MultiEdit', 'NotebookEdit', 'Write'], reads: ['Glob', 'Grep', 'LS', 'Read'], commands: ['Bash', 'PowerShell'], web: ['WebFetch', 'WebSearch'], calls: ['Agent', 'Task'] });
/** An event says only the name of a tool: never which file, nor what was asked. */
export const doingOf = (tool) => (tool === null ? null : Object.keys(DOING).find((one) => DOING[one].includes(tool)) ?? 'uses');
