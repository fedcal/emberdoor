import { definePart } from '../../core/part.mjs';
import { plain } from '../../core/plain.mjs';
import { EMPTY_DRAFT } from '../../core/tasks/create.mjs';
import { moved, named, withoutPart, withPart } from '../../core/tasks/split.mjs';
import { back, choose, isDone, itIsThis, keepHere, letGo, loadOpen, loadWays, look, merge, NEW, pendingIn, preview, previewMissing, resume, send, show, typeConditions, viewOf } from './flow.mjs';
import splitWords from './split-words.mjs';
import ownWords from './words.mjs';

const words = { en: { ...ownWords.en, ...splitWords.en }, it: { ...ownWords.it, ...splitWords.it } };

const wasTyped = ({ draft, split, typed }) => [...Object.keys(EMPTY_DRAFT).map((name) => draft[name]), typed, ...(split?.parts ?? []).map(({ title }) => title)].some((text) => text.trim() !== '');

const TITLES = { new: 'taskCreate.title', send: 'taskCreate.title.send', split: 'taskCreate.title.split' };
function headingOf({ taskCreate, example }) {
  const { mode, task, items, here, choice } = taskCreate ?? NEW;
  const key = plain(task?.key ?? '');
  const title = mode !== 'new' && task?.key && !example ? [TITLES[mode], { key }] : [TITLES.new];
  if (here || items?.every(isDone)) return { title, lead: null };
  if (mode !== 'new' && task?.key) return { title, lead: ['taskCreate.lead.of', { title: plain(task.fields.title.read ?? key) }] };
  return { title, lead: [choice.where === 'here' ? 'taskCreate.lead.here' : 'taskCreate.lead'] };
}

/** Another task, or the same one again: what was read of the platforms stays, and the words of a new task that were not sent. */
const begin = (kit, mode, id) => {
  const { ways, open, choice, draft, ...before } = viewOf(kit);
  // Another new task can always be begun: one that was sent and is not over is in the list above the form.
  const wasSent = mode === 'new' && before.items?.some(({ result }) => result);
  const isSame = before.mode === mode && before.id === id && !before.here && !wasSent && !before.items?.every(isDone);
  merge(kit, isSame ? { note: null } : { ...NEW, ways, open, choice, draft, mode, id });
};
const split = (kit, next) => merge(kit, { split: next(viewOf(kit).split), problems: {}, note: null });

/**
 * A new task on GitHub, on Jira or only here (E-05), one of this computer that goes to one of them, and one that is divided by hand (E-07). Every one
 * of them is a page of its own, and is reached from the list of the tasks or from the page of one.
 */
export default definePart({
  id: 'taskCreate', place: 'page', from: 'tasks', words, screen: () => import('./screen.jsx'),
  heading: headingOf,
  commands: ['ways', 'task', 'open', 'prepare', 'prepareParts', 'keepParts', 'send', 'resume', 'look', 'itIsThis', 'letGo', 'page'].map((name) => `taskCreate.${name}`),
  perProject: { taskCreate: null },
  unsaved: ({ taskCreate }) => taskCreate !== null && wasTyped(taskCreate) && !taskCreate.here && !taskCreate.items?.every(isDone),
  onProject: loadOpen,
  onShow: show,
  actions: (kit) => ({
    /** Each is followed by `session.show('taskCreate')`. */
    beginTask: () => begin(kit, 'new', null),
    beginSending: (id) => begin(kit, 'send', id),
    beginSplit: (id) => begin(kit, 'split', id),
    askCreateWays: () => loadWays(kit),
    askCreateOpen: () => loadOpen(kit),
    chooseCreate: (change) => choose(kit, change),
    typeCreate(name, value) { const { draft, problems } = viewOf(kit); merge(kit, { draft: { ...draft, [name]: value }, problems: { ...problems, [name]: null }, note: null }); },
    typeConditions: (typed) => typeConditions(kit, typed),
    typePart: (part, title) => split(kit, (now) => named(now, part, title)),
    putCondition: (condition, part) => split(kit, (now) => moved(now, condition, part)),
    addPart() { split(kit, withPart); kit.moveTo(`part-title-${viewOf(kit).split.parts.length - 1}`); },
    removePart(part) { split(kit, (now) => withoutPart(now, part)); kit.moveTo('parts-title'); },
    previewCreate: () => preview(kit),
    previewMissing: () => previewMissing(kit),
    leavePreview: () => back(kit),
    sendCreate: () => (pendingIn(viewOf(kit).items).length > 0 ? send(kit) : undefined),
    keepCreateHere: () => keepHere(kit),
    resumeCreate: (writeId) => resume(kit, writeId),
    lookForCreate: (writeId) => look(kit, writeId),
    itIsThisOne: (writeId, number) => itIsThis(kit, writeId, number),
    letGoCreate: (writeId) => letGo(kit, writeId),
    openCreated: (provider, number) => kit.act('taskCreate.page', { project: kit.get().project.path, provider, number }),
  }),
});
