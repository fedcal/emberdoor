/**
 * An analysis written in a form (E-41 to E-45), on the computer's side. The draft is the one of drafting.mjs, and so are its queue and
 * its versions. The window sends the words of the fields that changed, and at most one act; all of it is kept, or none.
 *
 * `stamp` names the text that the window has: its digest, or `new:<language>` for an analysis of which nothing was written yet. That one
 * is not kept, so it can still be begun in another language.
 *
 * Words that the document cannot take are kept beside it, in `held` of the draft, with the field they were typed in. No version is made
 * while there are any.
 */
import { CommandError } from '../../core/command-error.mjs';
import { branchOf, LANGUAGES, pathOf, SECTIONS, skeletonOf } from '../../core/tasks/analysis.mjs';
import { isSuspect, readOutside, visibleLine } from '../../core/tasks/suspect-text.mjs';
import { movedSince } from './drafting.mjs';
import { formOf, isBlank, withAct, withField } from './forms.mjs';
import { gapsOf } from './page.mjs';
import { partsOf } from './pieces.mjs';

const NEW = 'new:';
/** Of a condition of the platform: as much as a person reads before taking it. */
const LONGEST_CONDITION = 2_000;
const MOST_CHANGES = 200;
/** What is wrong with the words, and can be put right by the person: the words are kept. Anything else is no field of the form. */
const TO_CORRECT = ['hidden-signs', 'breaks-parts', 'hides-rest', 'no-place', 'answer-to-nothing'];
const ACTS = ['add-condition', 'drop-condition', 'restore-condition', 'take-conditions'];

const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const fail = (reason) => { throw new CommandError(`analysis-${reason}`); };
const isRead = ({ state }) => ['found', 'absent'].includes(state);
const textsOf = ({ versions = [] }) => versions.map(({ text }) => text).filter((text) => text !== null);
const placeOf = (field) => { const [what, id] = field.split(':'); return { part: id, condition: 'proofs', touch: 'changes', questions: 'questions' }[what]; };

const newDraft = (task, language) => ({ language, base: null, text: skeletonOf({ language, title: task.fields.title.read ?? task.key }), typing: null, place: null });
const draftFrom = ({ language }, { commit, text }) => ({ language, base: { commit, text }, text, typing: null, place: null });

/** The parts of the version that have a title, code or a table in them: those are changed in the file, and a form would show them as signs. */
function inFile({ base, language }) {
  const parts = base ? partsOf(base.text, language) ?? [] : [];
  return parts.filter(({ id, pieces }) => id !== 'proofs' && pieces.some(({ kind }, i) => kind !== 'text' && !(id === 'changes' && isOfTouches(pieces, i)))).map(({ id }) => id);
}
/** The table of what it touches, its mark, and the title above them. */
const isOfTouches = (pieces, i) => [i, i + 1].some((at) => /^<!-- emberdoor:touches -->/.test(pieces[at]?.text ?? '')) && (pieces[i].kind !== 'heading' || /^### /.test(pieces[i].text));

/* ------------------------------------------------------------------ what the window gets */

function conditionsOf(now, before) {
  const { state, rows } = now;
  const is = (row) => { const old = before?.rows.find(({ id }) => id === row.id); return !before || !old ? 'new' : isSame(old, row) ? 'same' : 'changed'; };
  return { state, rows: rows.map((row) => ({ ...row, is: is(row) })), dropped: (before?.rows ?? []).map(({ id }) => id).filter((id) => !rows.some((row) => row.id === id)) };
}

/** What the platform says about when it is done, as it would come in, and the name of that list. */
function outsideOf({ fields, source }, sha) {
  const rows = (fields.conditions?.read ?? []).map((text) => ({ words: visibleLine(text, LONGEST_CONDITION), isSuspect: isSuspect(readOutside(text)) }));
  return rows.length === 0 || source.provider === 'local' ? null : { provider: source.provider, rows, shown: sha(JSON.stringify(rows)) };
}

const countIn = (rows, is) => rows.filter((row) => row.is === is).length;
function changedIn(form, old, conditions) {
  if (!old) return null;
  const parts = form.parts.filter(({ id, words }, i) => id !== 'proofs' && words !== old.parts[i].words).length;
  const answers = Object.keys(form.touches.rows).filter((area) => !isSame(form.touches.rows[area], old.touches.rows[area])).length;
  return { parts, corrected: countIn(conditions.rows, 'changed'), added: countIn(conditions.rows, 'new'), dropped: conditions.dropped.length, answers };
}

function formView({ kept, found, draft }, { task, sha }) {
  const { language, base, text, place, held = {} } = draft;
  const form = formOf(text, language) ?? fail('unreadable');
  const old = base && formOf(base.text, language);
  const conditions = conditionsOf(form.conditions, old?.conditions);
  const { state, rows, doubts } = form.touches;
  const locked = inFile(draft);
  const isKept = kept.state === 'found';
  return {
    language, place, at: kept.at, isNew: base === null, isDamaged: kept.state === 'damaged', isTyping: draft.typing !== null,
    stamp: isKept || base ? sha(text) : `${NEW}${language}`,
    where: { branch: branchOf(task.key), file: pathOf(task.key, language) },
    number: isRead(found) ? (found.versions?.length ?? 0) + 1 : null,
    moved: isRead(found) ? movedSince({ found, draft }) : { kind: 'not-known' },
    held: Object.fromEntries(Object.entries(held).map(([field, words]) => [field, { text: words, reason: withField(text, language, field, words).reason ?? null }])),
    parts: form.parts.map((part) => ({ ...part, isInFile: part.id !== 'proofs' && (part.words === null || locked.includes(part.id)) })),
    conditions, questions: form.questions,
    touches: { state, rows, doubts, unknown: Object.keys(rows).filter((area) => rows[area].answer === 'not-known' || doubts[area]).length, before: Object.fromEntries(Object.keys(rows).filter((area) => old?.touches.rows[area] && old.touches.rows[area].answer !== rows[area].answer).map((area) => [area, old.touches.rows[area].answer])) },
    gaps: gapsOf({ language, versions: found.versions ?? [], text }), changed: changedIn(form, old, conditions), outside: outsideOf(task, sha),
  };
}

/* ------------------------------------------------------------------ what it does */

/** The document and what is held after each field of the request. */
function filled(draft, changes) {
  const locked = inFile(draft);
  return changes.reduce((now, { field, text }) => {
    if (locked.some((id) => field === `part:${id}` || (id === 'questions' && field === 'questions'))) fail('in-file');
    const next = withField(now.text, now.language, field, text);
    if (!next.ok && !TO_CORRECT.includes(next.reason)) fail(next.reason);
    const { [field]: _, ...held } = now.held ?? {};
    return { ...now, text: next.ok ? next.text : now.text, held: next.ok ? held : { ...held, [field]: text }, place: placeOf(field) };
  }, draft);
}

const isChange = (one) => typeof one?.field === 'string' && typeof one.text === 'string';
const isAct = (act) => act === null || (typeof act === 'object' && typeof act.do === 'string');
/** Without the names that say nothing: a draft with nothing held is as it was before there was any. */
const tidy = ({ held, ...draft }) => (held && Object.keys(held).length > 0 ? { ...draft, held } : draft);

const isDropAgreed = (askToConfirm, which, words) => askToConfirm({ title: ['confirm.analysis.drop', { id: which }], button: ['confirm.analysis.drop.do', { id: which }], lines: [['confirm.analysis.drop.what', { text: visibleLine(words) }]] });

/** The document after one act on the conditions. A row that is in no version as it is now goes away only after a yes. */
async function acted({ draft, found }, { do: what, which, shown }, { task, sha, askToConfirm }) {
  if (!ACTS.includes(what)) fail('no-piece');
  if (!isRead(found)) fail('versions-not-read');
  const { language, base, text } = draft;
  const outside = outsideOf(task, sha);
  if (what === 'take-conditions' && outside?.shown !== shown) fail('outside-changed');
  const row = formOf(text, language).conditions.rows.find(({ id }) => id === which);
  const isMine = row && !textsOf(found).some((one) => formOf(one, language)?.conditions.rows.some((other) => isSame(other, row)));
  if (what === 'drop-condition' && isMine && (row.what || row.code || row.product) && !await isDropAgreed(askToConfirm, which, row.what || row.code || row.product)) return draft;
  const next = withAct(text, language, { do: what, which: String(which), earlier: textsOf(found), base: base?.text, outside: outside?.rows.map(({ words }) => words) });
  if (!next.ok) fail(next.reason);
  const held = what === 'drop-condition' ? Object.fromEntries(Object.entries(draft.held ?? {}).filter(([field]) => !field.startsWith(`condition:${which}:`))) : draft.held;
  return { ...draft, text: next.text, held, place: 'proofs' };
}

export function createWriting({ drafts, branch, inTurn, askToConfirm, sha }) {
  /** What is there. Without a draft, the text that the window has says from which version it goes on, also when another one arrived. */
  async function stand({ folder, task, stamp }, language) {
    const [kept, found] = await Promise.all([drafts.read(task.id), branch.read(folder, task.key)]);
    if (kept.state === 'newer') throw new CommandError('newer');
    if (kept.state === 'found') return stamp === undefined || sha(kept.draft.text) === stamp ? { kept, found, draft: kept.draft } : fail('changed');
    if (!isRead(found)) fail('versions-not-read');
    if (stamp === undefined) return { kept, found, draft: found.state === 'found' ? draftFrom(found, found) : newDraft(task, language) };
    const begun = LANGUAGES.find((one) => stamp === NEW + one);
    if (begun) return { kept, found, draft: newDraft(task, begun) };
    const version = found.versions?.findLast(({ text }) => text !== null && sha(text) === stamp);
    return version ? { kept, found, draft: draftFrom(found, version) } : fail('changed');
  }

  async function keep(task, now, draft) {
    const isNothing = !draft.held && draft.typing === null && (draft.base ? draft.text === draft.base.text : isBlank(draft.text, draft.language));
    if (isNothing) { if (now.kept.state === 'found') await drafts.remove(task.id); return { ...now, draft, kept: { state: 'absent', at: null } }; }
    return { ...now, draft, kept: { state: 'found', at: await drafts.save(task.id, draft) } };
  }

  return {
    async form({ folder, task }, { language }) {
      if (!LANGUAGES.includes(language)) throw new CommandError('unexpected');
      return formView(await inTurn(() => stand({ folder, task }, language)), { task, sha });
    },
    async fill(about, { changes, act }) {
      if (!Array.isArray(changes) || changes.length > MOST_CHANGES || !changes.every(isChange) || !isAct(act)) throw new CommandError('unexpected');
      return inTurn(async () => {
        const now = await stand({ ...about, stamp: String(about.stamp) });
        if (now.draft.typing) fail('still-typing');
        const written = filled(now.draft, changes);
        const draft = tidy(act ? await acted({ ...now, draft: written }, act, { task: about.task, sha, askToConfirm }) : written);
        return formView(await keep(about.task, now, draft), { task: about.task, sha });
      });
    },
  };
}

/** How far a new one is, for the page of the task (E-40). Null for corrections of a version. */
export function progressOf(draft) {
  if (!draft || draft.base) return null;
  const form = formOf(draft.text, draft.language);
  if (!form) return null;
  const { rows, doubts } = form.touches;
  const isWritten = ({ id, words }) => (id === 'proofs' ? form.conditions.rows.some(({ what }) => what) : Boolean(words));
  const unknown = Object.keys(rows).filter((area) => rows[area].answer === 'not-known' || doubts[area]).length;
  return { progress: { written: form.parts.filter(isWritten).length, parts: SECTIONS.length, conditions: form.conditions.rows.length, unknown, areas: Object.keys(rows).length } };
}
