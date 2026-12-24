/**
 * Counts of passing tests that the record holds outside the runs the gate knows (ROADMAP M94,
 * decision of 2026-12-24).
 *
 * "M09 is complete: 1061 tests pass" is what a coordinator writes when an agent hands its work back,
 * and "2717 tests pass" is what a script of the project printed that counts them for the release
 * notes. No test the gate can read ran, and the claim is not invented either: the gate warns. A claim
 * without a number is not a report anybody can trace, and stays refused.
 *
 * Of another agent only what the runtime itself marks is read: a message with `origin.kind` peer or
 * coordinator, the `<result>` of a task notification, the result of an Agent call. The summary of a
 * background command is left out: the agent that started it wrote it. Of a command only what it
 * printed in this turn, with no word of a failure, and no number that stands in the command itself:
 * `echo "412 tests pass"` reports nothing. Pure functions. Node standard library only.
 */
const AGENT_TOOLS = new Set(['Agent', 'Task']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);
const FROM_AGENTS = new Set(['peer', 'coordinator']);
const MAX_LINES = 5000;
const MAX_TEXT = 256 * 1024;
const MAX_LINE = 4000;

/** 2.268 and 2,268 are 2268. */
export const plainNumbers = (text) => String(text ?? '').replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1');
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (typeof x?.text === 'string' ? x.text : '')).join('\n') : '');

/** `412 tests`, `412/412 plugin tests`, `412 passed`; then `tests pass (412)`, `tests: 412`. */
const BEFORE = /(?<![\w.,:-])(\d{1,7})(?:\/\d{1,7})?[*_`]{0,3}[ \t]{1,3}(?:\p{L}[\p{L}-]{0,20}[ \t]{1,3}){0,2}(?:tests?|pass\w{0,6}|superat\w)(?!\w)/giu;
const AFTER = /(?<!\w)(?:tests?|pass\w{0,6}|superat\w)[^\w\n]{1,6}(?:at |on )?(\d{1,7})(?![\w.,]*\w|[ \t]{0,3}(?:m?s|min\w*|sec\w*|files?)(?!\w))/giu;
/** The numbers of tests a text gives. */
export const countsIn = (text) => [...new Set([...text.matchAll(BEFORE), ...text.matchAll(AFTER)].map((m) => Number(m[1])))];

const SAYS_PASSED = /pass|superat|verd[ei]|green|succe|(?<!\d)0 (?:fail|fallit)|\bno fail/i;
/** `3 failed`, `fail: 3`, `it fails`; not `412 ℹ fail 0`, where the number before the word is of the line before. */
const SAYS_FAILED = /(?<![\d.,])[1-9]\d{0,6}[ \t]{1,3}(?:\p{L}{1,20}[ \t]{1,3}){0,2}(?:fail(?:s|ing|ed|ures?)?(?![:= \t]{1,4}0(?!\d))|fallit|broken)|\bfail(?:s|ing|ed|ures?)?[:= \t]{1,4}[1-9]|\bfails\b/iu;

const blocksOf = (entry) => (Array.isArray(entry.message?.content) ? entry.message.content : []);
const passingCounts = (text) => text.split('\n').map((l) => l.slice(0, MAX_LINE)).filter((l) => SAYS_PASSED.test(l) && !SAYS_FAILED.test(l)).flatMap(countsIn);

/** The counts of passing tests in one entry, by who gave them. `calls`: the Agent and shell calls seen so far. */
function countsOf(entry, calls, inTurn) {
  const source = entry.type === 'attachment' ? entry.attachment : entry;
  const kind = source?.origin?.kind;
  const said = plainNumbers(textOf(entry.type === 'attachment' ? source?.prompt : entry.message?.content).slice(-MAX_TEXT));
  if (FROM_AGENTS.has(kind)) return passingCounts(said).map((count) => ({ count, by: 'agent' }));
  if (kind === 'task-notification') return passingCounts(/<result>([\s\S]*)/.exec(said)?.[1] ?? '').map((count) => ({ count, by: 'agent' }));
  return blocksOf(entry).filter((c) => c?.type === 'tool_result' && c.is_error !== true && calls.has(c.tool_use_id)).flatMap((c) => {
    const call = calls.get(c.tool_use_id);
    const text = plainNumbers(textOf(c.content).slice(-MAX_TEXT));
    if (AGENT_TOOLS.has(call.name)) return passingCounts(text).map((count) => ({ count, by: 'agent' }));
    if (!inTurn || SAYS_FAILED.test(text)) return [];
    const command = plainNumbers(call.input?.command);
    return passingCounts(text).filter((count) => !command.includes(String(count))).map((count) => ({ count, by: 'command' }));
  });
}

/** Every count the record holds, with when it was given. */
function reported(lines, turnKey) {
  const calls = new Map();
  const out = [];
  const window = lines.slice(-MAX_LINES);
  const turnAt = turnKey ? window.findLastIndex((l) => l.includes(`"uuid":"${turnKey}"`)) : -1;
  window.forEach((line, i) => {
    if (!/"origin"|"tool_result"|"name":"(?:Agent|Task|Bash|PowerShell)"/.test(line)) return;
    let entry;
    try { entry = JSON.parse(line); } catch { return; }
    if (entry === null || typeof entry !== 'object') return;
    for (const c of blocksOf(entry)) if (c?.type === 'tool_use' && (AGENT_TOOLS.has(c.name) || SHELL_TOOLS.has(c.name))) calls.set(c.id, c);
    const at = typeof entry.timestamp === 'string' ? entry.timestamp : null;
    out.push(...countsOf(entry, calls, i > turnAt).map((r) => ({ ...r, at })));
  });
  return out;
}

/**
 * Who gave every count these sentences claim, with no edit of the project made since: 'agent' when
 * other agents gave them all, 'command' when a command of this turn printed one; null when one of them stands nowhere, or none is claimed.
 * @param {string[]} sentences  those that claim passing tests, their numbers plain
 * @param {string[]} lines  the transcript as far as it was read
 * @param {{since?: string|null, turnKey?: string|null}} [options]  since: only what was given after it counts; turnKey: the entry that opened the turn
 */
export function sourceOfCounts(sentences, lines, { since = null, turnKey = null } = {}) {
  const claimed = [...new Set(sentences.flatMap(countsIn))];
  if (!claimed.length) return null;
  const known = reported(lines, turnKey).filter((r) => since === null || (r.at !== null && r.at > since));
  const givers = claimed.map((n) => { const by = known.filter((r) => r.count === n).map((r) => r.by); return by.includes('agent') ? 'agent' : by[0] ?? null; });
  if (givers.includes(null)) return null;
  return givers.includes('command') ? 'command' : 'agent';
}
