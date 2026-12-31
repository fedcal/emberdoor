/**
 * What the window does while an analysis is corrected. `analysisEdit` is null, or `{ id, view, field, text, dirty, saved, lost, restored,
 * choices, refused }`: `view` as the computer's side gives it, `field` the piece whose words are open, `dirty` while they are only in this
 * window, `lost` why they could not be saved.
 */
import { isWorking } from '../../core/session.mjs';

/** Soon enough for the two seconds of REQ-DESK-213, and not at every letter. */
const SOON_MS = 500;

export const partId = (id) => `analysis-part-${id}`;
export const pieceId = (field) => `analysis-piece-${field.replace(':', '-')}`;

const about = ({ project }, { id, view }) => ({ project: project?.path, id, stamp: view.stamp });
const set = (kit, more) => kit.change({ analysisEdit: { ...kit.get().analysisEdit, ...more } });
const isSame = (one, other) => one?.id === other.id && one.field === other.field && one.view.stamp === other.view.stamp;

/** Each of these comes back with another text, or with none, and closes the field that is open then. */
const CLOSING = Object.freeze(['analysis.keep', 'analysis.back', 'analysis.join', 'analysis.save', 'analysis.discard']);
/** While one of them is on its way nothing else is begun: what a person typed meanwhile would go away with the field. */
function isClosing(kit) {
  if (!CLOSING.some((command) => isWorking(kit.get(), command))) return false;
  kit.say('error.busy');
  return true;
}

/** Saves what is typed, by itself. While it cannot, `lost` stays, and each letter tries again. */
function createSaving(kit) {
  let timer = null;
  function later() { timer ??= setTimeout(store, SOON_MS); }
  async function store() {
    clearTimeout(timer);
    timer = null;
    const edit = kit.get().analysisEdit;
    if (!edit?.dirty) return;
    const { field, text } = edit;
    const reply = await kit.request('analysis.type', { ...about(kit.get(), edit), field, text });
    const now = kit.get().analysisEdit;
    if (!isSame(now, edit)) return;
    const dirty = !reply.ok || now.text !== text;
    set(kit, { dirty, lost: reply.ok ? null : reply.error, saved: reply.ok ? reply.data.at : now.saved });
    if (reply.ok && dirty) later();
  }
  return { later, store, stop() { clearTimeout(timer); timer = null; } };
}

const CLOSED = Object.freeze({ field: null, text: '', dirty: false, lost: null, choices: {}, refused: null });

/** What is done to one paragraph, or to one part. */
const ofPieces = (kit, { saving, press, show }) => ({
  openPiece(field, text) { if (isClosing(kit)) return; set(kit, { field, text, dirty: false, lost: null, refused: null }); kit.moveTo(pieceId(field)); },
  typePiece(text) { if (isClosing(kit)) return; set(kit, { text, dirty: true }); saving.later(); },
  savePiece: saving.store,
  /** The words stay as they were. */
  async leavePiece() {
    const edit = kit.get().analysisEdit;
    saving.stop();
    await press('analysis.type', { field: edit.field, text: null }, ({ at }) => { set(kit, { ...CLOSED, saved: at }); kit.moveTo(partId(edit.field.split(':')[0])); });
  },
  async keepPiece() {
    const { field, text } = kit.get().analysisEdit;
    saving.stop();
    await press('analysis.keep', { field, text }, (view) => {
      // Not agreed: the words that were typed are still in the field.
      if (view.typing) { set(kit, { view, dirty: false, saved: view.at, choices: {} }); return; }
      show(view);
      kit.moveTo(partId(field.split(':')[0]));
    });
    if (kit.get().analysisEdit?.dirty) saving.later();
  },
  putPartBack: (part) => press('analysis.back', { part }, (view) => { show(view); kit.moveTo(partId(part)); }),
});

/** What is done to all the corrections together. */
const ofWhole = (kit, { saving, press, show }, reload) => ({
  async correctAnalysis() {
    const { project, analysis: { id }, analysisEdit: other } = kit.get();
    // Those of another task that are only in this window: a second field would take their place.
    if (other?.dirty && other.id !== id) { kit.say(`error.${other.lost ?? 'draft-not-written'}`); return; }
    await kit.act('analysis.edit', { project: project?.path, id }, (view) => {
      const { typing } = view;
      kit.change({ analysisEdit: { ...CLOSED, id, view, saved: view.at, restored: view.wasThere, ...(typing && { field: typing.field, text: typing.text }) } });
      kit.moveTo(view.wasThere && view.place ? partId(view.place) : 'analysis-correcting');
    }, 'analysis.opening');
  },
  chooseText(id, whose) { set(kit, { choices: { ...kit.get().analysisEdit.choices, [id]: whose } }); },
  /** Still a version to go on from: another one arrived after the choices were made. Its text is on the page now, and nothing is chosen. */
  joinAnalysis() {
    const { choices, view: { moved } } = kit.get().analysisEdit;
    return press('analysis.join', { choices, seen: moved.commit }, (view) => {
      show(view);
      kit.say(view.moved ? 'analysis.moved.again' : 'analysis.joined');
      kit.moveTo(view.moved ? 'analysis-moved' : 'analysis-correcting');
    });
  },
  discardAnalysis: () => press('analysis.discard', {}, async ({ gone }) => { if (!gone) return; saving.stop(); kit.change({ analysisEdit: null }); await reload(); kit.moveTo('panel-analysis'); }),
  /** Back to the document. What was typed is saved first, and when it cannot be, the page stays. */
  async leaveCorrecting() {
    await saving.store();
    if (kit.get().analysisEdit?.dirty) return;
    kit.change({ analysisEdit: null });
    await reload();
    kit.moveTo('panel-analysis');
  },
  saveAnalysis: () => press('analysis.save', {}, async ({ outcome, number, reason, numbers, folder = null }) => {
    if (outcome !== 'saved') { set(kit, { refused: { reason, numbers, folder } }); kit.moveTo('analysis-refused'); return; }
    kit.change({ analysisEdit: null });
    kit.confirm('analysis.saved', { number });
    await reload();
    kit.moveTo('panel-analysis');
  }),
});

export function correcting(kit, { reload }) {
  const saving = createSaving(kit);
  /** Asks for a change of the draft, and draws the text that comes back. */
  const press = async (command, more, use, working = 'analysis.saving') => {
    if (isClosing(kit)) return undefined;
    const edit = kit.get().analysisEdit;
    return kit.act(command, { ...about(kit.get(), edit), ...more }, (data) => (kit.get().analysisEdit?.id === edit.id ? use(data) : null), working);
  };
  const show = (view, more = {}) => set(kit, { ...CLOSED, view, saved: view.at, restored: false, ...more });

  const own = { saving, press, show };
  return { ...ofPieces(kit, own), ...ofWhole(kit, own, reload) };
}
