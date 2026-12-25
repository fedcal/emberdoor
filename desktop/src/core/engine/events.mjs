/**
 * What may be told about a run: the event of interface 3 (docs/requirements/app-tasks-interfaces.md), and the only
 * reader of it. An event holds names, times and results. It has no place for a text of the conversation, a path
 * outside the project or what a tool was given: a value that could be one is not cut or cleaned, the whole event is
 * refused, and so is one with a field that is not on the list.
 *
 * What this cannot see: one word without spaces has the form of a name. Who makes the news must take names from the
 * places where the program puts names.
 */
export const VERSION = 1;
export const QUIET_AFTER_MS = 60_000;

export const KINDS = Object.freeze(['ready', 'worker-started', 'worker-busy', 'worker-ended', 'question', 'question-closed', 'handoff', 'waiting-for-service', 'quiet', 'phase-ended', 'run-ended']);
export const STATUSES = Object.freeze(['completed', 'failed', 'stopped', 'not-known']);
const WORST_LAST = Object.freeze(['completed', 'not-known', 'stopped', 'failed']);
/** Of two things said of one end, the one that must not be forgotten: a later `completed` changes nothing. */
export const worse = (one, other) => (WORST_LAST.indexOf(one) > WORST_LAST.indexOf(other) ? one : other);
export const ABOUT =Object.freeze(['permission', 'choice']);
export const ENDINGS = Object.freeze(['finished', 'stopped', 'limit', 'signed-out', 'no-network', 'program-ended', 'plugins-missing', 'mode', 'refused']);

/** The interface has one list of fields for all kinds. Which of them a kind needs, and which it may have, is said here. */
const FIELDS = Object.freeze({
  ready: { needs: [], may: [] },
  'worker-started': { needs: ['worker'], may: [] },
  'worker-busy': { needs: ['worker'], may: ['tool'] },
  'worker-ended': { needs: ['worker', 'status'], may: [] },
  question: { needs: ['question'], may: ['worker', 'tool'] },
  'question-closed': { needs: ['question'], may: ['worker'] },
  handoff: { needs: ['handoff'], may: ['worker'] },
  'waiting-for-service': { needs: [], may: ['worker'] },
  quiet: { needs: [], may: ['worker'] },
  'phase-ended': { needs: ['status'], may: [] },
  'run-ended': { needs: ['ended'], may: [] },
});

/** A name, never a sentence, a path or an option: it begins with a letter or a digit, and has no space and no slash. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;
/** `github:owner/repository#70`, `jira:site/PROJECT#PRE-70`, `local:#LOCAL-1`: a place has two parts or none, so it is no path. */
const PART = '(?!\\.{1,2}[/#])[A-Za-z0-9._-]{1,150}';
const TASK = new RegExp(`^(?:local:|(?:github|jira):${PART}/${PART})#[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`);
/** One folder or file, in any alphabet. `.` and `..` are looked for apart. */
const SEGMENT = /^[\p{L}\p{N}._][\p{L}\p{M}\p{N}._-]*$/u;
const LONGEST_PATH = 400;
const LONGEST_TOOL = 100;

export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isName = (value) => typeof value === 'string' && NAME.test(value);
export const isTaskId = (value) => typeof value === 'string' && TASK.test(value);
/** A path inside the project, with `/` on every system. Whether a link leads out of it is seen only by who opens it. */
export const isInside = (value) => typeof value === 'string' && value.length <= LONGEST_PATH
  && value.split('/').every((part) => SEGMENT.test(part) && part !== '.' && part !== '..');

/** A moment as the interface writes it, `2026-12-25T10:12:03Z`. */
export const timeOf = (ms) => `${new Date(ms).toISOString().slice(0, 19)}Z`;
const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && timeOf(Date.parse(value)) === value;

/** `Math.abs`: a clock that was set back says as little about who is at work as one that went on for a minute. */
export const isSilent = (heardAt, now) => Math.abs(now - heardAt) >= QUIET_AFTER_MS;

const onlyHas = (value, needs, may) => needs.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => needs.includes(key) || may.includes(key));
const isNameOrNothing = (value) => value === undefined || value === null || isName(value);

const CHECKS = Object.freeze({
  worker: (value) => isObject(value) && onlyHas(value, ['id'], ['agent', 'parent']) && isName(value.id) && isNameOrNothing(value.agent) && isNameOrNothing(value.parent),
  tool: (value) => isName(value) && value.length <= LONGEST_TOOL,
  status: (value) => STATUSES.includes(value),
  question: (value) => isObject(value) && onlyHas(value, ['id', 'about'], []) && isName(value.id) && ABOUT.includes(value.about),
  handoff: (value) => isObject(value) && onlyHas(value, ['file', 'valid'], []) && isInside(value.file) && typeof value.valid === 'boolean',
  ended: (value) => ENDINGS.includes(value),
});
const copied = (value) => (isObject(value) ? Object.freeze({ ...value }) : value);

/** What happened, without the run, the number and the time: `raw` as a frozen copy, or null when any part of it is not right. */
export function readNews(raw) {
  if (!isObject(raw) || !KINDS.includes(raw.kind)) return null;
  const { kind, ...fields } = raw;
  const { needs, may } = FIELDS[kind];
  if (!onlyHas(fields, needs, may) || !Object.entries(fields).every(([name, value]) => CHECKS[name](value))) return null;
  return Object.freeze({ kind, ...Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, copied(value)])) });
}

/** A whole event, or null. There is no way to get a part of one. */
export function readEvent(raw) {
  if (!isObject(raw)) return null;
  const { v, runId, taskId, seq, at, ...rest } = raw;
  if (v !== VERSION || !isName(runId) || !isTaskId(taskId) || !Number.isSafeInteger(seq) || seq < 1 || !isTime(at)) return null;
  const news = readNews(rest);
  return news && Object.freeze({ v, runId, taskId, seq, at, ...news });
}
