/**
 * Counts of passing tests that another agent reported (ROADMAP M94, decision of 2026-12-24).
 *
 * "M09 is complete: 1061 tests pass" is what a coordinator writes when an agent hands its work back.
 * No test ran in the turn, and the claim is not invented. It is still not checked, so the gate warns.
 * Only what the runtime itself marks as coming from another agent is read: a message with
 * `origin.kind` peer or coordinator, the `<result>` of a task notification, the result of an Agent
 * call. The summary of a background command is left out: the agent that started it wrote it. A claim
 * without a number is not a report anybody can trace. Pure functions. Node standard library only.
 */
const AGENT_TOOLS = new Set(['Agent', 'Task']);
const FROM_AGENTS = new Set(['peer', 'coordinator']);
const MAX_LINES = 5000;

/** 2.268 and 2,268 are 2268. */
export const plainNumbers = (text) => String(text ?? '').replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1');
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (typeof x?.text === 'string' ? x.text : '')).join('\n') : '');

/** `412 tests`, `412/412 plugin tests`, `412 passed`; then `tests pass (412)`, `tests: 412`. */
const BEFORE = /(?<![\w.,:-])(\d{1,7})(?:\/\d{1,7})?[*_`]{0,3}[ \t]{1,3}(?:\p{L}[\p{L}-]{0,20}[ \t]{1,3}){0,2}(?:tests?|pass\w{0,6}|superat\w)(?!\w)/giu;
const AFTER = /(?<!\w)(?:tests?|pass\w{0,6}|superat\w)[^\w\n]{1,6}(?:at |on )?(\d{1,7})(?![\w.,]*\w|[ \t]{0,3}(?:m?s|min\w*|sec\w*|files?)(?!\w))/giu;
const countsIn = (text) => [...new Set([...text.matchAll(BEFORE), ...text.matchAll(AFTER)].map((m) => Number(m[1])))];

const SAYS_PASSED = /pass|superat|verd[ei]|green|succe|(?<!\d)0 (?:fail|fallit)|\bno fail/i;
const SAYS_FAILED = /(?<![\d.,])[1-9]\d{0,6}[ \t]{1,3}(?:\p{L}{1,20}[ \t]{1,3}){0,2}(?:fail|fallit|broken)|\bfail(?:s|ing|ed|ures?)?[:= \t]{1,4}[1-9]|\bfails\b/iu;

/** The parts of an entry that another agent wrote. `calls`: the ids of the Agent calls. */
function reportsIn(entry, calls) {
  const source = entry.type === 'attachment' ? entry.attachment : entry;
  const kind = source?.origin?.kind;
  const text = plainNumbers(textOf(entry.type === 'attachment' ? source?.prompt : entry.message?.content));
  if (FROM_AGENTS.has(kind)) return [text];
  if (kind === 'task-notification') return [/<result>([\s\S]*)/.exec(text)?.[1] ?? ''];
  const blocks = Array.isArray(entry.message?.content) ? entry.message.content : [];
  return blocks.filter((c) => c?.type === 'tool_result' && c.is_error !== true && calls.has(c.tool_use_id)).map((c) => plainNumbers(textOf(c.content)));
}

/** Every count that an agent gave as passed, with when it said so. */
function reported(lines) {
  const calls = new Set();
  const out = [];
  for (const line of lines.slice(-MAX_LINES)) {
    if (!/"origin"|"tool_result"|"name":"(?:Agent|Task)"/.test(line)) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry === null || typeof entry !== 'object') continue;
    for (const c of Array.isArray(entry.message?.content) ? entry.message.content : []) if (c?.type === 'tool_use' && AGENT_TOOLS.has(c.name)) calls.add(c.id);
    const at = typeof entry.timestamp === 'string' ? entry.timestamp : null;
    for (const text of reportsIn(entry, calls)) {
      const passing = text.split('\n').filter((l) => SAYS_PASSED.test(l) && !SAYS_FAILED.test(l));
      out.push(...passing.flatMap((l) => countsIn(l.slice(0, 4000))).map((count) => ({ count, at })));
    }
  }
  return out;
}

/**
 * Does every count these sentences claim stand in what another agent reported, with no edit of the
 * project made since?
 * @param {string[]} sentences  those that claim passing tests, their numbers plain
 * @param {string[]} lines  the transcript as far as it was read
 * @param {string|null} lastEdit  when the last edit of this turn was made
 */
export function relayedCounts(sentences, lines, lastEdit = null) {
  const claimed = [...new Set(sentences.flatMap(countsIn))];
  if (!claimed.length) return false;
  const known = reported(lines).filter((r) => lastEdit === null || (r.at !== null && r.at > lastEdit));
  return claimed.every((n) => known.some((r) => r.count === n));
}
