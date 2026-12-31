/**
 * What the window does while an analysis is written by hand. `analysisWrite` is null, or `{ id, tab, state: 'reading' | 'read' | 'failed',
 * view, error, typed, dirty, lost, refused, opened }`: `view` as the computer's side gives it, `typed` the words of each field as they were
 * typed, `dirty` the fields whose words are only in this window, `lost` why they could not be saved, `opened` the conditions being corrected.
 */
import { questionsOf } from './fields.mjs';

/** Soon enough for the two seconds of REQ-DESK-213, and not at every letter. */
const SOON_MS = 500;
const FRESH = Object.freeze({ view: null, error: null, typed: {}, dirty: [], lost: null, refused: null, opened: [] });

const stateIn = (kit) => kit.get().analysisWrite;
const set = (kit, more) => kit.change({ analysisWrite: { ...stateIn(kit), ...more } });
const about = (kit) => ({ project: kit.get().project?.path, id: stateIn(kit).id });
const only = (all, names) => Object.fromEntries(Object.entries(all).filter(([name]) => names.includes(name)));

/** Reads the form. Words that are not saved yet stay on top of it. */
async function read(kit) {
  const { id } = stateIn(kit);
  const reply = await kit.request('analysis.form', { ...about(kit), language: kit.get().settings.language });
  const now = stateIn(kit);
  if (now?.id !== id) return;
  if (!reply.ok) { set(kit, now.view ? { lost: reply.error } : { state: 'failed', error: reply.error }); return; }
  set(kit, { state: 'read', view: reply.data, error: null, typed: only(now.typed, now.dirty) });
}

/** The fields of a condition that `act` took away, by the view that came back. A letter typed while it went has no place any more. */
const isTakenAway = (act, view) => (field) => act?.do === 'drop-condition' && field.startsWith(`condition:${act.which}:`) && !view.conditions.rows.some(({ id }) => id === act.which);

/** One save after the other: each has the `stamp` that the one before gave. With `act` it is a press, which says that it is working. */
function createSaving(kit) {
  let timer = null;
  let last = Promise.resolve();
  /** How often the person changed something: a version that was asked for before the last time does not have it. */
  let count = 0;
  const later = () => { timer ??= setTimeout(() => save(), SOON_MS); };

  async function ask(input, isPress) {
    if (!isPress) return kit.request('analysis.fill', input);
    let reply = { ok: false, error: null };
    await kit.act('analysis.fill', input, (data) => { reply = { ok: true, data }; }, 'analysis.saving');
    return reply;
  }

  async function send(act) {
    const { id, view, typed, dirty } = stateIn(kit) ?? {};
    if (!view || (!act && dirty.length === 0)) return Boolean(view);
    const reply = await ask({ ...about(kit), stamp: view.stamp, changes: dirty.map((field) => ({ field, text: typed[field] })), act }, act !== null);
    const now = stateIn(kit);
    if (now?.id !== id) return false;
    if (!reply.ok) { if (!act) set(kit, { lost: reply.error }); return false; }
    const isGone = isTakenAway(act, reply.data);
    const left = now.dirty.filter((field) => !isGone(field) && (!dirty.includes(field) || now.typed[field] !== typed[field]));
    set(kit, { view: reply.data, typed: only(now.typed, Object.keys(now.typed).filter((field) => !isGone(field))), dirty: left, lost: null });
    if (left.length > 0) later();
    return true;
  }

  function save(act = null) {
    clearTimeout(timer);
    timer = null;
    if (act) count += 1;
    const done = last.then(() => send(act));
    last = done.catch(() => {});
    return done;
  }
  return { typed() { count += 1; later(); }, changes: () => count, save, stop() { clearTimeout(timer); timer = null; } };
}

/** What is typed, and what one press writes in a field. */
const ofFields = (kit, saving) => {
  function type(field, text) {
    const { typed, dirty } = stateIn(kit);
    set(kit, { typed: { ...typed, [field]: text }, dirty: [...new Set([...dirty, field])], refused: null });
    saving.typed();
  }
  const typeRows = (rows) => type('questions', JSON.stringify(rows));
  return {
    typeInForm: type,
    /** A choice is saved at once: what it means for the others is seen beside it. */
    chooseInForm(field, value) { type(field, value); return saving.save(); },
    typeQuestion(index, side, text) { typeRows(questionsOf(stateIn(kit)).map((row, i) => (i === index ? { ...row, [side]: text } : row))); },
    addQuestion() { const rows = questionsOf(stateIn(kit)); typeRows([...rows, { ask: '', answer: '' }]); kit.moveTo(`write-question-${rows.length}`); },
    async sayNoQuestion(words) {
      const { typed, dirty } = stateIn(kit);
      set(kit, { typed: only(typed, Object.keys(typed).filter((one) => one !== 'questions')), dirty: dirty.filter((one) => one !== 'questions') });
      type('part:questions', words);
      await saving.save();
    },
  };
};

const ofConditions = (kit, saving) => {
  /** The act, with all that was typed before it. When it did not go well what was typed is saved without it, and the page is read again. */
  async function press(act) {
    if (await saving.save(act)) return true;
    await saving.save();
    if (stateIn(kit)?.dirty.length === 0) await read(kit);
    return false;
  }
  const close = (which) => set(kit, { opened: stateIn(kit).opened.filter((id) => id !== which) });
  return {
    async addCondition() { if (await press({ do: 'add-condition' })) kit.moveTo(`write-${stateIn(kit).view.conditions.rows.at(-1).id}-what`); },
    async takeConditions() { if (await press({ do: 'take-conditions', shown: stateIn(kit).view.outside.shown })) kit.moveTo('write-conditions'); },
    async dropCondition(which) {
      if (!await press({ do: 'drop-condition', which }) || stateIn(kit).view.conditions.rows.some(({ id }) => id === which)) return;
      close(which);
      kit.moveTo('write-conditions');
    },
    async restoreCondition(which) { if (await press({ do: 'restore-condition', which })) kit.moveTo('write-conditions'); },
    openCondition(which, isOpen) {
      const { opened } = stateIn(kit);
      set(kit, { opened: isOpen ? [...opened, which] : opened.filter((id) => id !== which) });
      kit.moveTo(isOpen ? `write-${which}-what` : `open-${which}`);
    },
  };
};

/** After a version was made while the person went on: whether it has all of it. What it does not have goes into a new draft first. */
async function hasAll(kit, saving) {
  await saving.save();
  if (stateIn(kit)) await read(kit);
  const now = stateIn(kit);
  return !now || (now.dirty.length === 0 && now.view.at === null);
}

const ofPage = (kit, saving) => ({
  /** Gets the page ready for the task that is open. False when words of another one are only in this window: they would be lost. */
  async writeAnalysis(tab = null) {
    const { task, analysisEdit, analysisWrite } = kit.get();
    const isOther = analysisWrite?.dirty.length > 0 && analysisWrite.id !== task?.id;
    if (!task || isOther || analysisEdit?.dirty) { kit.say(`error.${analysisWrite?.lost ?? analysisEdit?.lost ?? 'draft-not-written'}`); return false; }
    const kept = analysisWrite?.dirty.length > 0 ? analysisWrite : FRESH;
    kit.change({ analysisEdit: null, analysisWrite: { ...kept, id: task.id, state: 'reading', tab: tab ?? 'text' } });
    await read(kit);
    const { view } = stateIn(kit);
    if (!tab && view?.at && ['proofs', 'changes'].includes(view.place)) set(kit, { tab: view.place === 'proofs' ? 'conditions' : 'text' });
    return true;
  },
  readForm: () => read(kit),
  async saveAgain() {
    if (await saving.save() || stateIn(kit)?.lost !== 'analysis-changed') return;
    await read(kit);
    await saving.save();
  },
  showInForm(tab, place = null) { set(kit, { tab }); if (place) kit.moveTo(place); },
  /**
   * The number of the new version, or null when the page stays: it was not saved, and the words are all still there, or it was
   * saved without what was typed meanwhile, and the page says so.
   */
  async saveForm() {
    if (!await saving.save() || stateIn(kit).dirty.length > 0) return null;
    const before = saving.changes();
    let made = null;
    await kit.act('analysis.save', about(kit), async ({ outcome, number, reason, numbers, folder }) => {
      if (outcome !== 'saved') { set(kit, { refused: { reason, numbers, folder } }); kit.moveTo('analysis-refused'); return; }
      if (saving.changes() !== before && !await hasAll(kit, saving)) { kit.confirm('analysisWrite.saved.before', { number }); return; }
      made = number;
      kit.change({ analysisWrite: null });
    }, 'analysis.saving');
    return made;
  },
  sayFormSaved(number) { kit.confirm('analysis.saved', { number }); kit.moveTo('panel-analysis'); },
  /** Back to the task. When something could not be saved the page stays. */
  async leaveForm() {
    const isSaved = await saving.save();
    if (stateIn(kit)?.dirty.length > 0) return false;
    if (isSaved || !stateIn(kit)?.view) kit.change({ analysisWrite: null });
    return true;
  },
  async discardForm() {
    let isGone = false;
    await kit.act('analysis.discard', about(kit), ({ gone }) => { if (!gone) return; isGone = true; saving.stop(); kit.change({ analysisWrite: null }); });
    return isGone;
  },
});

export function form(kit) {
  const saving = createSaving(kit);
  return { ...ofFields(kit, saving), ...ofConditions(kit, saving), ...ofPage(kit, saving) };
}

/** Something about the task changed. While something is being typed the page is not touched. */
export async function again(kit) {
  const now = stateIn(kit);
  if (kit.get().view === 'analysisWrite' && now?.state === 'read' && now.dirty.length === 0) await read(kit);
}
