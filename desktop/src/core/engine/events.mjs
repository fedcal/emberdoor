/**
 * What may be told about a run: the event of interface 3 (docs/requirements/app-tasks-interfaces.md), and the only
 * reader of it. The other things that pass through the port are read here too: an order, what a question is about and
 * the reply. Each reader gives a frozen copy, or null. An event holds names, times and results. It has no place for a text of the conversation, a path
 * outside the project or what a tool was given: a value that could be one is not cut or cleaned, the whole event is
 * refused, and so is one with a field that is not on the list.
 *
 * What a question is about is a text, so it is never in an event: `readQuestion` reads it, and the port keeps it.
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
export const ABOUT = Object.freeze(['permission', 'choice']);
/** Why a phase has failed, or why nobody knows how it ended. Only the port says it. */
export const CAUSES = Object.freeze(['branch-changed', 'program-failed', 'cut-short', 'not-told', 'work-not-over', 'no-result', 'result-invalid', 'blocked', 'could-not-check']);
/** The most characters that are kept of what a question is about: a first value, to be measured. */
export const LONGEST_QUESTION = 20_000;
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

const isTool = (value) => isName(value) && value.length <= LONGEST_TOOL;
const isCount = (value) => Number.isSafeInteger(value) && value >= 1;

const CHECKS = Object.freeze({
  worker: (value) => isObject(value) && onlyHas(value, ['id', 'run'], ['agent', 'parent']) && isName(value.id) && isCount(value.run) && isNameOrNothing(value.agent) && isNameOrNothing(value.parent),
  tool: isTool,
  status: (value) => STATUSES.includes(value),
  question: (value) => isObject(value) && onlyHas(value, ['id', 'about'], []) && isName(value.id) && ABOUT.includes(value.about),
  handoff: (value) => isObject(value) && onlyHas(value, ['file', 'valid'], []) && isInside(value.file) && typeof value.valid === 'boolean',
  ended: (value) => ENDINGS.includes(value),
});
const copied = (value) => (isObject(value) ? Object.freeze({ ...value }) : value);

/** What happened, without the run, the number, the time and the cause: `raw` as a frozen copy, or null when any part of it is not right. */
export function readNews(raw) {
  if (!isObject(raw) || !KINDS.includes(raw.kind)) return null;
  const { kind, ...fields } = raw;
  const { needs, may } = FIELDS[kind];
  if (!onlyHas(fields, needs, may) || !Object.entries(fields).every(([name, value]) => CHECKS[name](value))) return null;
  return Object.freeze({ kind, ...Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, copied(value)])) });
}

/** A phase that has failed, or whose end is not known, says why; nothing else has a cause. */
const isCaused = ({ kind, status }, more) => (kind === 'phase-ended' && (status === 'failed' || status === 'not-known') ? CAUSES.includes(more.cause) : !Object.hasOwn(more, 'cause'));

/** A whole event, or null. There is no way to get a part of one. */
export function readEvent(raw) {
  if (!isObject(raw)) return null;
  const { v, runId, taskId, seq, at, cause, ...rest } = raw;
  if (v !== VERSION || !isName(runId) || !isTaskId(taskId) || !isCount(seq) || !isTime(at)) return null;
  const news = readNews(rest);
  if (news === null || !isCaused(news, raw)) return null;
  return Object.freeze({ v, runId, taskId, seq, at, ...news, ...(cause === undefined ? {} : { cause }) });
}

/** Control characters, direction marks, and what has no width or cannot be drawn: nobody would see that they are there. */
const HIDDEN = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
const shown = (one) => (HIDDEN.test(one) ? `[U+${one.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}]` : one);

/** Keeps the texts of one question, hidden characters as codes, until there is no more room for all of them together. */
function keeper() {
  let left = LONGEST_QUESTION;
  let wasCut = false;
  return {
    keep(text) {
      let kept = '';
      for (const one of text) {
        const next = shown(one);
        if (wasCut || next.length > left) { wasCut = true; break; }
        kept += next;
        left -= next.length;
      }
      return kept;
    },
    wasCut: () => wasCut,
  };
}

const sameKeys = (value, keys) => isObject(value) && Object.keys(value).toSorted().join() === keys.toSorted().join();
const isText = (value) => typeof value === 'string';
/** Something that can be seen: not only spaces of any width, or the braille sign without dots. */
const isVisible = (value) => isText(value) && /[^\s\u2800]/u.test(value);
const isLine = (value) => sameKeys(value, ['name', 'text']) && isVisible(value.name) && isText(value.text);
/** At least one, each right and with a key of its own. */
const areKeyed = (list, isRight) => Array.isArray(list) && list.length > 0 && list.every((one) => isRight(one) && isName(one.key)) && new Set(list.map(({ key }) => key)).size === list.length;
const isOption = (value) => sameKeys(value, ['key', 'label', 'more']) && isVisible(value.label) && isText(value.more);
const isAsk = (value) => sameKeys(value, ['key', 'text', 'several', 'options']) && isVisible(value.text) && typeof value.several === 'boolean' && areKeyed(value.options, isOption);

function readPermission(raw, tool) {
  const isRight = sameKeys(raw, ['about', 'tool', 'lines', 'whole']) && raw.about === 'permission' && isTool(raw.tool) && Array.isArray(raw.lines) && raw.lines.every(isLine);
  if (!isRight) return Object.freeze({ about: 'permission', tool, lines: Object.freeze([]), whole: false });
  const { keep, wasCut } = keeper();
  const lines = [];
  for (const { name, text } of raw.lines) {
    if (wasCut()) break;
    lines.push(Object.freeze({ name: keep(name), text: keep(text) }));
  }
  // A line that shows nothing was not shown: who has nothing to say in it has to say that, as in "(empty)".
  const isShown = lines.length > 0 && lines.every(({ text }) => isVisible(text));
  return Object.freeze({ about: 'permission', tool: raw.tool, lines: Object.freeze(lines), whole: raw.whole === true && isShown && !wasCut() });
}

function readChoice(raw) {
  const isRight = sameKeys(raw, ['about', 'asks']) && raw.about === 'choice' && areKeyed(raw.asks, isAsk);
  const { keep, wasCut } = keeper();
  const optionOf = ({ key, label, more }) => Object.freeze({ key, label: keep(label), more: keep(more) });
  const asks = isRight ? raw.asks.map(({ key, text, several, options }) => Object.freeze({ key, text: keep(text), several, options: Object.freeze(options.map(optionOf)) })) : [];
  return Object.freeze({ about: 'choice', asks: Object.freeze(wasCut() ? [] : asks) });
}

/**
 * What a question is about, as data that a page can draw. `news` is the question, `raw` what came beside it.
 * What was cut or could not be read takes only a no: a permission then has `whole: false`, and a choice, which has no
 * such field, has nothing to choose.
 */
export const readQuestion = ({ question, tool = '' }, raw) => (question.about === 'permission' ? readPermission(raw, tool) : readChoice(raw));

/** The keys of one ask, all of them offered: one, or with `several` any number from one. */
const areChosen = ({ several, options }, keys) => Array.isArray(keys) && keys.length > 0 && (several || keys.length === 1)
  && new Set(keys).size === keys.length && keys.every((one) => options.some(({ key }) => key === one));

/** The reply as it goes to the program, or null when it does not fit what was asked. A no always fits. */
export function readReply(about, raw) {
  if (sameKeys(raw, ['allow']) && (raw.allow === false || (raw.allow === true && about.whole === true))) return Object.freeze({ allow: raw.allow });
  const { asks = [] } = about;
  const isRight = asks.length > 0 && sameKeys(raw, ['choices']) && sameKeys(raw.choices, asks.map(({ key }) => key)) && asks.every((ask) => areChosen(ask, raw.choices[ask.key]));
  return isRight ? Object.freeze({ choices: Object.freeze(Object.fromEntries(asks.map(({ key }) => [key, Object.freeze([...raw.choices[key]])]))) }) : null;
}

export const PIECES = Object.freeze(['ok', 'missing', 'too-old', 'not-known']);
/** A check: only what is on the list, and a version only when it looks like one. The rest is not known, never fine. */
export function readCheck(raw) {
  const piece = (name) => (PIECES.includes(raw?.[name]) ? raw[name] : 'not-known');
  const version = isText(raw?.version) && /^\d[0-9A-Za-z.+-]{0,63}$/.test(raw.version) ? raw.version : null;
  return Object.freeze({ program: piece('program'), signedIn: piece('signedIn'), plugins: piece('plugins'), version });
}

export const PHASES =Object.freeze(['draft', 'analysis', 'analysis-changes', 'tests', 'code', 'documents', 'checks', 'changes', 'prepare-release']);
const LEAST_USD = 0.01;
const ORDER_NEEDS = ['taskId', 'phase', 'folder', 'team', 'materials'];
const isMaterial = (value) => sameKeys(value, ['what', 'outside']) && isText(value.what) && typeof value.outside === 'boolean';
const isFullPath = (value) => isText(value) && /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(value);

/** An order as it is given to a program, or null when any part of it is not right. Nothing in it can be read as an option. */
export function readOrder(raw) {
  if (!isObject(raw) || !onlyHas(raw, ORDER_NEEDS, ['approval', 'resume', 'limitUsd'])) return null;
  const { taskId, phase, folder, team, materials, approval = null, resume = null, limitUsd = null } = raw;
  const isRight = isTaskId(taskId) && PHASES.includes(phase) && isFullPath(folder)
    && Array.isArray(team) && team.every(isName) && Array.isArray(materials) && materials.every(isMaterial)
    && (approval === null || isInside(approval)) && (resume === null || isName(resume)) && (limitUsd === null || (Number.isFinite(limitUsd) && limitUsd >= LEAST_USD));
  if (!isRight) return null;
  return Object.freeze({ taskId, phase, folder, team: Object.freeze([...team]), materials: Object.freeze(materials.map((one) => Object.freeze({ ...one }))), approval, resume, limitUsd });
}
