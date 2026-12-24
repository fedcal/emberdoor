/**
 * The form on the delivery file, in the window. docs/connect-and-config.md says what a screen reads and calls. The
 * places a reader is moved to are the dotted names of the fields, `<list>.add` for the button that adds an item, and
 * `config-errors` and `config-review`.
 */
import { replaceAt, valueAt } from '../../core/at.mjs';
import { checkSummary, notChecked } from '../../core/delivery-check.mjs';
import { listOf } from '../../core/delivery-fields.mjs';
import { addItem, closedForm, moveItem, removeItem } from '../../core/delivery-form.mjs';
import { readDeliveryOnShow } from '../../core/project-files.mjs';
import { isWorking } from '../../core/session.mjs';

/** Besides what was read: whether something was typed, the difference, whether the file is another one by now, and what the command line says of it. */
const fresh = (read) => ({ ...read, unsaved: false, review: null, changed: false, check: null });
/** Nothing is said to be wrong. */
const RIGHT = Object.freeze({ errors: [], errorsMore: 0 });
const put = ({ get, change }, next) => change({ form: { ...get().form, ...next } });
/** Every request says which project it is about: the one on the page. */
const here = (kit) => ({ project: kit.get().project?.path });

export async function loadForm(kit, project = kit.get().project, still = () => kit.get().project === project) {
  const reply = await kit.request('config.open', { project: project?.path });
  if (still()) kit.change({ form: fresh(reply.ok ? reply.data : closedForm('failed')) });
}

/** What a person does to the form. Nothing of it leaves the window. */
function editing(kit) {
  const { get, change, moveTo, say, goOn } = kit;
  /** Every change makes the difference an old one. While the file is being written nothing can be typed: it is read again after. */
  function edit(next, more = {}) {
    if (!get().form?.draft) return false;
    if (isWorking(get(), 'config.write')) { say('error.busy'); return false; }
    goOn();
    // A check is about the file, and what is on the page is not the file any more.
    put(kit, { draft: next(get().form.draft), review: null, check: null, unsaved: true, ...more });
    change({ unsaved: true, leaving: false });
    return true;
  }
  /** The errors name an item by its place, so they go when the places change. */
  function editList(list, next, focus, said, values) {
    if (!edit(next, RIGHT)) return;
    if (said) say(said, values);
    moveTo(focus(valueAt(get().form.draft, list).length));
  }
  const firstOf = (list, index) => `${list}.${index}.${listOf(list).fields[0].id}`;
  return {
    setFormField: (name, text) => { edit((draft) => replaceAt(draft, name, text)); },
    addFormItem: (list) => editList(list, (draft) => addItem(draft, list), (count) => firstOf(list, count - 1)),
    removeFormItem: (list, index) => editList(list, (draft) => removeItem(draft, list, index), (count) => (count === 0 ? `${list}.add` : firstOf(list, Math.min(index, count - 1))), 'form.removed'),
    moveFormItem: (list, index) => editList(list, (draft) => moveItem(draft, list, index), () => firstOf(list, index - 1), 'form.moved', { number: index }),
    dropComments: (yes) => { edit((draft) => ({ ...draft, dropComments: yes === true })); },
  };
}

/** What a page shows after an answer about the difference. What was typed stays until the person reads the file again. */
function show(kit, { outcome, errors, errorsMore, review }) {
  const { change, moveTo, say } = kit;
  if (outcome === 'changed') { put(kit, { review: null, changed: true }); say('form.changed'); moveTo('config-errors'); }
  if (outcome === 'wrong') { put(kit, { errors, errorsMore, review: null }); moveTo('config-errors'); }
  if (outcome === 'nothing') { put(kit, { ...RIGHT, review: null, unsaved: false }); change({ unsaved: false }); say('form.nothing'); }
  if (outcome === 'shown') { put(kit, { ...RIGHT, review }); moveTo('config-review'); }
}

/** After writing, without a notice of its own: that the file was written is what the person waits for. */
async function checkWritten(kit) {
  const { form } = kit.get();
  const reply = await kit.request('config.check', here(kit));
  if (kit.get().form === form) put(kit, { check: reply.ok ? reply.data : notChecked('failed') });
}

export function formActions(kit) {
  const { get, change, moveTo, say, confirm, act } = kit;
  return {
    ...editing(kit),
    /** Reads the file again. What was typed and not written is lost. */
    async loadForm() { await Promise.all([loadForm(kit), readDeliveryOnShow(kit)]); change({ unsaved: false }); moveTo('title'); },
    async reviewForm() {
      const draft = get().form?.draft;
      // Something may be typed meanwhile: then the answer is about another draft.
      if (draft) await act('config.review', { ...here(kit), draft }, (answer) => { if (get().form.draft === draft) show(kit, answer); });
    },
    closeReview() { put(kit, { review: null }); moveTo('title'); },
    async writeForm() {
      const id = get().form?.review?.id;
      if (id === undefined) return;
      let written = false;
      await act('config.write', { ...here(kit), id }, (answer) => {
        if (answer.outcome === 'changed') { show(kit, answer); return; }
        written = answer.outcome === 'written';
        if (written) { change({ form: fresh(answer.form), delivery: answer.delivery, unsaved: false }); moveTo('title'); }
        (written ? confirm : say)(`form.${answer.outcome}`);
      });
      if (written) await checkWritten(kit);
    },
    /** Asks the command line about the file on the disk, which is not what is typed here. */
    async checkForm() {
      const { form } = get();
      if (form) await act('config.check', here(kit), (check) => { if (get().form === form) { put(kit, { check }); say(...checkSummary(check)); } });
    },
  };
}
