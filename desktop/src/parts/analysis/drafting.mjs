/**
 * An analysis being corrected (E-14). The draft is on this computer and only the person sees it. The window sends the words of one
 * piece, never the whole document: the text stays here, and each request says with `stamp` which text it was made from.
 */
import { CommandError } from '../../core/command-error.mjs';
import { changesIn } from '../../core/line-changes.mjs';
import { plain } from '../../core/plain.mjs';
import { isClean } from '../../core/tasks/analysis.mjs';
import { joinedAnalyses, renamed } from './joining.mjs';
import { partsOf, withPart, withPiece, writersOf } from './pieces.mjs';

const MOST_SAID = 160;
/** The window corrects one analysis at a time, and can hold words of another that could not be saved. */
const MOST_OPENED = 4;
const partIn = (field) => field.split(':')[0];
const orWhy = ({ ok, text, reason }) => { if (!ok) throw new CommandError(`analysis-${reason}`); return text; };
const wholeOf = (part) => part?.pieces.map(({ text }) => text).join('\n\n') ?? '';

/** The conditions are joined one by one, with every version in sight: a number that one of them had is not given again. */
const joinedWith = (found, { language, base, text }, choices) => joinedAnalyses({ language, base: base?.text ?? null, mine: text, theirs: found.text, versions: found.versions.map((one) => one.text ?? ''), choices });

/** What came in the meantime, or null: `newer` with its commit, who saved it, what it changes and which numbers of the draft it moves, `gone`, `other-language`, or `not-read`. */
export function movedSince({ found, draft }) {
  const { language, base } = draft;
  if (!['found', 'absent'].includes(found.state)) return { kind: 'not-read' };
  if (found.state === 'absent') return base ? { kind: 'gone' } : null;
  if (found.commit === base?.commit) return null;
  if (found.language !== language) return { kind: 'other-language' };
  const { number, by, at } = found.versions.at(-1);
  const { changed, conflicts, renumbered } = joinedWith(found, draft);
  return { kind: 'newer', commit: found.commit, number, by, at, changed: changed.filter((id) => !/^(?:before:|end$)/.test(id)), conflicts, renumbered };
}

/** `stamp` names the text. A piece that is not in the version from which the person began is theirs. */
export function viewOf(now, sha) {
  const { found, draft: { language, base, text, typing, place }, state, at } = now;
  const parts = partsOf(text, language);
  if (!parts) throw new CommandError('analysis-unreadable');
  const before = partsOf(base?.text ?? '', language) ?? [];
  const writer = writersOf(found.versions ?? [], language);
  return {
    language, at, stamp: sha(text), typing, place, wasThere: state === 'found', isDamaged: state === 'damaged', moved: movedSince(now),
    parts: parts.map((part) => {
      const old = before.find(({ id }) => id === part.id);
      const known = new Set(old?.pieces.map((piece) => piece.text));
      const isChanged = wholeOf(old) !== wholeOf(part);
      return {
        ...part, isChanged, changes: isChanged ? changesIn(wholeOf(old), wholeOf(part)).lines : [],
        pieces: part.pieces.map((piece) => ({ ...piece, isMine: !known.has(piece.text), by: known.has(piece.text) ? writer(part.id, piece.text)?.by ?? null : null })),
      };
    }),
  };
}

/** The draft as it is now, or a new one from the last version, and the only way to change it. */
function createKeeper({ drafts, branch, sha }) {
  let last = Promise.resolve();
  /** Where a person began who has no draft yet. The first letter goes on from there, whatever arrived or went away in between. */
  const opened = new Map();
  const nameOf = (folder, task) => JSON.stringify([folder, task.id]);
  function remember(folder, task, draft) {
    opened.delete(nameOf(folder, task));
    opened.set(nameOf(folder, task), draft);
    if (opened.size > MOST_OPENED) opened.delete(opened.keys().next().value);
  }
  /** One change after the other: each reads the draft, and writes all of it. */
  const inTurn = (act) => { const done = last.then(act); last = done.catch(() => {}); return done; };

  /** `stamp` is of the text that the window has, and nothing when it opens the analysis. */
  async function current(folder, task, stamp = null) {
    const [kept, found] = await Promise.all([drafts.read(task.id), branch.read(folder, task.key)]);
    if (kept.state === 'newer') throw new CommandError('newer');
    if (kept.state === 'found') return { ...kept, found };
    const begun = opened.get(nameOf(folder, task));
    if (stamp !== null && begun && sha(begun.text) === stamp) return { state: kept.state, at: null, found, draft: begun };
    if (found.state !== 'found') throw new CommandError(found.state === 'absent' ? 'analysis-not-there' : 'analysis-not-read');
    const { language, commit, text } = found;
    const draft = { language, base: { commit, text }, text, typing: null, place: null };
    if (stamp === null) remember(folder, task, draft);
    return { state: kept.state, at: null, found, draft };
  }
  /** Keeps what `make` gives. When nothing is left of what the person wrote there is no draft any more. */
  const change = ({ folder, task, stamp }, make) => inTurn(async () => {
    const now = await current(folder, task, stamp);
    if (sha(now.draft.text) !== stamp) throw new CommandError('analysis-changed');
    const draft = await make(now.draft, now);
    if (draft === now.draft) return now;
    const isNothing = draft.typing === null && !draft.held && draft.text === draft.base?.text;
    if (isNothing) { await drafts.remove(task.id); remember(folder, task, draft); return { ...now, state: 'absent', at: null, draft }; }
    return { ...now, state: 'found', draft, at: await drafts.save(task.id, draft) };
  });
  return { inTurn, current, change };
}

/** `drafts` is the service, `branch` the versions, `sha` gives a text its name. */
export function createDrafting({ drafts, branch, askToConfirm, sha }) {
  const { inTurn, current, change } = createKeeper({ drafts, branch, sha });
  const mayDelete = (text) => askToConfirm({
    title: ['confirm.analysis.delete'], button: ['confirm.analysis.delete.do'], lines: [['confirm.analysis.delete.what', { text: plain(text.replace(/\s+/g, ' ').slice(0, MOST_SAID)) }]],
  });

  return {
    inTurn,
    async open(about) { return viewOf(await inTurn(() => current(about.folder, about.task)), sha); },
    /** What is in the open field, as it is typed. `text` is null when the field was closed. */
    async type(about, { field, text }) {
      const { at } = await change(about, (draft) => ({ ...draft, typing: text === null ? null : { field, text }, place: partIn(field) }));
      return { at };
    },
    async keep(about, { field, text }) {
      if (!isClean(text)) throw new CommandError('analysis-hidden-signs');
      const now = await change(about, async (draft) => {
        const next = orWhy(withPiece(draft.text, draft.language, field, text));
        if (text.trim() === '' && !await mayDelete(partsOf(draft.text, draft.language).flatMap(({ pieces }) => pieces).find((one) => one.field === field).text)) return { ...draft, typing: { field, text } };
        return { ...draft, text: next, typing: null, place: partIn(field) };
      });
      return viewOf(now, sha);
    },
    async putBack(about, { part }) {
      return viewOf(await change(about, (draft) => {
        if (draft.typing) throw new CommandError('analysis-still-typing');
        return { ...draft, text: orWhy(withPart(draft.text, draft.base?.text ?? '', draft.language, part)), place: part };
      }), sha);
    },
    /**
     * Goes on from the version that arrived meanwhile. Where both changed the same part, `choices` says whose text stays. They are
     * about the version `seen`: when another one is there by now nothing is joined, and the view has the two texts of now.
     */
    async join(about, { choices, seen }) {
      return viewOf(await change(about, (draft, { found }) => {
        if (draft.typing) throw new CommandError('analysis-still-typing');
        if (found.state !== 'found' || found.language !== draft.language) throw new CommandError('analysis-cannot-join');
        if (found.commit !== seen) return draft;
        const { text, renumbered } = joinedWith(found, draft, choices);
        if (text === null) throw new CommandError('analysis-choose');
        return { ...draft, base: { commit: found.commit, text: found.text }, text, ...(draft.held && { held: renamed(draft.held, renumbered) }) };
      }), sha);
    },
    async discard({ task }) {
      if (!await askToConfirm({ title: ['confirm.analysis.discard'], button: ['confirm.analysis.discard.do'], lines: [['confirm.analysis.discard.what']] })) return { gone: false };
      await inTurn(() => drafts.remove(task.id));
      return { gone: true };
    },
  };
}
