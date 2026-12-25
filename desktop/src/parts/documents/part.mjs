import { definePart } from '../../core/part.mjs';
import { plain, visible } from '../../core/plain.mjs';
import words from './words.mjs';

/** The place of a heading in the window: the words of a document make its id, so it never is one of the app's own. */
export const placeOf = (id) => `doc-${id}`;
/** The name of the document that is open, where the keyboard goes. */
export const TOP = 'document-top';
/** The words above it that say that it is old: the keyboard goes there first, or they would be scrolled out of sight. */
export const OLD = 'document-old';

/** What the page still says after a press that led nowhere. A new outcome without words is said as `stale`. */
const SAID = ['opened', 'kept', 'missing', 'other', 'outside', 'link', 'refused', 'not-known', 'not-shown', 'stale'];
const sayOf = (kit, { outcome, file = '' }) => kit.say(`documents.link.${SAID.includes(outcome) ? outcome : 'stale'}`, { file: visible(file) });

const isOld = (documents, id) => documents?.old?.some((one) => one.id === id) ?? false;

/** Takes the next state of the list. When the page that is open proves to be old, it is said, and the keyboard stays where it is. */
function take(kit, documents) {
  const { documents: before, documentPage: page } = kit.get();
  kit.change({ documents });
  if (page && isOld(documents, page.id) && !isOld(before, page.id)) kit.say('documents.old.found');
}

/** The windows that are asking for more of their list: each has one row of looks, whatever list is open. */
const looking = new WeakSet();
/**
 * Has the documents of the list looked at, a few at a time, while its page is shown. It says nothing and holds nothing
 * up. What fails leaves the rest `waiting`, and `stopped` for the page to say so.
 */
async function look(kit) {
  if (looking.has(kit)) return;
  looking.add(kit);
  try {
    for (;;) {
      const { project, documents, view } = kit.get();
      if (view !== 'documents' || !documents?.waiting?.length || documents.stopped) return;
      const { ok, data } = await kit.request('documents.look', { project: project.path, listing: documents.listing });
      const now = kit.get();
      if (now.project === project && now.documents?.listing === documents.listing) take(kit, { ...documents, ...(ok && data.state === 'read' ? data : { stopped: true }) });
    }
  } finally { looking.delete(kit); }
}

async function load(kit) {
  await kit.act('documents.load', { project: kit.get().project?.path }, (documents) => kit.change({ documents, documentPage: null }), 'documents.loading');
  // Not waited for: the list is there, and a project that opens has more to do.
  look(kit);
}

/** The first time that the page is shown, and after another project was opened: the one before may still be read. */
async function loadOnce(kit) {
  await kit.settled('documents.load');
  const { project, documents, example } = kit.get();
  if (project && !documents && !example) await load(kit);
  else look(kit);
}

/** Moves to a heading of the open page, or says that it is not in what is open now. */
function moveToHeading(kit, id) {
  const { contents = [] } = kit.get().documentPage ?? {};
  if (contents.some((one) => one.id === id)) kit.moveTo(placeOf(id));
  else kit.say('documents.link.no-heading');
}

/** Says which title a link leads to, and stays where it is: before it a person has to know that the page is old. */
function sayHeading(kit, id) {
  const heading = kit.get().documentPage.contents?.find((one) => one.id === id);
  if (heading) kit.say('documents.link.further', { title: plain(heading.text) });
  else kit.say('documents.link.no-heading');
}

const read = (kit, id, { part = null, heading = null } = {}) => kit.act('documents.read', { project: kit.get().project?.path, listing: kit.get().documents?.listing, id, part }, async (documentPage) => {
  if (documentPage.state === 'stale') { await load(kit); kit.say('documents.changed'); return; }
  kit.change({ documentPage });
  const saysOld = part === null && isOld(kit.get().documents, id);
  kit.moveTo(saysOld ? OLD : TOP);
  if (heading) (saysOld ? sayHeading : moveToHeading)(kit, heading);
}, 'documents.opening');

const headingIn = (address) => { try { return decodeURIComponent(address.slice(1)); } catch { return address.slice(1); } };

/** The documents of the project, read in the app. It only reads: what changes them is a task. */
export default definePart({
  id: 'documents', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  heading: () => ({ title: ['documents.title'], lead: ['documents.lead'] }),
  commands: ['documents.load', 'documents.look', 'documents.read', 'documents.open', 'documents.show'],
  quiet: ['documents.look'],
  /** `documents` is the last list of the project, and `documentPage` the document that is open. */
  perProject: { documents: null, documentPage: null },
  onShow: loadOnce,
  onProject: (kit) => (kit.get().view === 'documents' ? loadOnce(kit) : undefined),
  actions: (kit) => ({
    loadDocuments: () => load(kit),
    openDocument: (id) => read(kit, id),
    openDocumentPart: (part) => read(kit, kit.get().documentPage.id, { part }),
    /** Back to the list, where the keyboard finds the group again. */
    closeDocument(place) { kit.goOn(); kit.change({ documentPage: null, status: null }); kit.moveTo(place ?? 'title'); },
    moveToHeading: (id) => moveToHeading(kit, id),
    /** `link` is a node of the page. What leaves it goes by its number: the address stays on the computer's side. */
    async followDocumentLink({ n, kind, address }) {
      if (kind === 'heading') { moveToHeading(kit, headingIn(address)); return; }
      let next = null;
      await kit.act('documents.open', { project: kit.get().project?.path, reading: kit.get().documentPage?.reading, link: n }, (said) => { if (said.outcome === 'document') next = said; else sayOf(kit, said); }, 'documents.following');
      if (next) await read(kit, next.id, { heading: next.heading });
    },
    showDocument: (id) => kit.act('documents.show', { project: kit.get().project?.path, listing: kit.get().documents?.listing, id }, ({ outcome }) => kit.say(outcome === 'shown' ? 'documents.shown' : 'documents.not-there'), 'documents.following'),
  }),
});
