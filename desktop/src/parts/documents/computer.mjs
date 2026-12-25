/**
 * The documents of the open project. The window never sends a path or an address: it names a page by its number in the
 * last list, and a link by its number in the last page, both kept here. A number of an older one is `stale`.
 */
import path from 'node:path';
import { createDocumentFiles } from '../../computer/tasks/document-files.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { plain } from '../../core/plain.mjs';
import { LARGEST } from '../../core/tasks/document/read.mjs';
import { DOCUMENTS, foldersOf, formatOf, groupsOf, outlineOf, targetOf } from './groups.mjs';
import { pageOf } from './pages.mjs';

/** The dialog cuts a text of more than 200 characters and takes 20 lines: the longest address, of 2048, fits in 13. */
const EACH = 160;

/**
 * An address in lines that the dialog shows as they are: it cuts a long text, and writes some characters in another way.
 * Null when that would happen, because then the person would say yes to something else.
 */
export function partsOfAddress(address) {
  const parts = address.match(new RegExp(`[\\s\\S]{1,${EACH}}`, 'gu')) ?? [];
  return parts.length > 0 && parts.every((one) => plain(one) === one) ? parts : null;
}

const once = (names) => [...new Set(names)];
const at = (all, number) => (Number.isInteger(number) && number >= 0 ? all[number] : undefined);

/**
 * One look reads documents until it has had this long, or this many bytes: the page shows them, and asks for more. Each
 * is twice as long as the one before, up to `LONGEST` times the first: git walks the whole history at every look.
 */
const LOOK_MS = 250;
const LOOK_BYTES = 1024 ** 2;
const LONGEST = 8;

const isHere = (signal) => { if (signal.aborted) throw new CommandError('other-project'); };

/** What the next documents of the list say, one at least. */
async function outlinesOf(files, { folder, files: names, outlines: { length: from }, looks }, signal) {
  const outlines = [];
  const share = Math.min(2 ** looks, LONGEST);
  const end = performance.now() + LOOK_MS * share;
  let weight = 0;
  for (let id = from; id < names.length && (id === from || (performance.now() < end && weight < LOOK_BYTES * share)); id += 1) {
    isHere(signal);
    const { bytes } = await files.read(folder, names[id], LARGEST);
    weight += bytes?.length ?? 0;
    outlines.push({ id, file: names[id], ...(bytes ? outlineOf(bytes, names[id]) : { title: null, wasRead: false, documents: [], code: [] }) });
  }
  return outlines;
}

/**
 * The list with its next documents looked at. git is asked only about the files that they name and that no other one
 * named before, and the first time about the documents: `tracked` and `dates` grow, and are null from the moment that git
 * does not say.
 */
async function lookedOn(files, list, signal) {
  const more = await outlinesOf(files, list, signal);
  const named = once(more.flatMap(({ documents, code }) => [...documents.map(({ file }) => file), ...code])).filter((one) => !list.asked.has(one));
  const known = list.tracked && (named.length > 0 ? await files.known(list.folder, named, { signal }) : new Set());
  const code = known ? once(more.flatMap((one) => one.code)).filter((one) => known.has(one)) : [];
  const undated = [...(list.looks === 0 ? list.files : []), ...code].filter((one) => !list.dates?.has(one));
  const dates = list.dates && (undated.length > 0 ? await files.history(list.folder, undated, { signal }) : new Map());
  isHere(signal);
  return { ...list, looks: list.looks + 1, outlines: [...list.outlines, ...more], asked: new Set([...list.asked, ...named]), tracked: known && new Set([...list.tracked, ...known]), dates: dates && new Map([...list.dates, ...dates]) };
}

/** What the window knows of a list: the groups of what was looked at, and in `waiting` the documents that were not. */
const shownOf = ({ files: names, outlines, tracked, dates }) => ({
  ...groupsOf({ outlines, tracked, dates }), history: tracked !== null && dates !== null,
  waiting: names.slice(outlines.length).map((file, i) => ({ id: outlines.length + i, file, title: null, date: null, author: null, ...dates?.get(file) })),
});

/** Where a link between files of the project leads, as git knows it. Nothing on the disk is asked. */
async function inProject(files, { folder, from, address, list, signal }) {
  const target = targetOf(from, address);
  if (!target) return { outcome: 'outside' };
  const { file, heading } = target;
  const id = list.files.indexOf(file);
  if (id >= 0) return { outcome: 'document', id, heading };
  if (list.links.includes(file)) return { outcome: 'link', file };
  const known = await files.known(folder, [file], { signal });
  return { outcome: known ? (known.has(file) ? 'other' : 'missing') : 'not-known', file };
}

/** Out of the app only after a yes to the whole address, in a dialog of the system that the page cannot draw. */
async function outside({ askToConfirm, openPage }, { kind, address }) {
  const parts = partsOfAddress(address);
  if (!parts) return { outcome: 'not-shown' };
  const agreed = await askToConfirm({
    title: [`confirm.documents.${kind}`], button: [`confirm.documents.${kind}.open`],
    lines: [[`confirm.documents.${kind}.explain`], ...parts.map((part) => ['confirm.documents.address', { part }])],
  });
  if (!agreed) return { outcome: 'kept' };
  await openPage(address);
  return { outcome: 'opened' };
}

/** A list of which no document was looked at yet. The history is slow, and is asked for at the first look. */
function begun({ folder, listing, names, links }) {
  const listed = new Set([...names, ...links]);
  return { folder, listing, files: names, links, looks: 0, outlines: [], asked: listed, tracked: listed, dates: new Map() };
}

/** Shows the file in its folder. It opens nothing: a page of HTML opened in a browser could ask for anything. */
async function shownInFolder(files, showFile, { folder, file }) {
  const { state } = await files.read(folder, file, 0);
  if (!['read', 'too-large'].includes(state)) return { outcome: state };
  await showFile(path.join(folder, ...file.split('/')));
  return { outcome: 'shown' };
}

const REFUSED = (reason) => ({ shown: { state: 'refused', reason }, links: [] });

export function commands({ project, workbench, askToConfirm, openPage, showFile }) {
  const files = createDocumentFiles({ describe: (given) => workbench.describe(given) });
  let count = 0;
  let list = null;
  let page = null;
  /** The file that the window means, when its list is the last one and of the project that is open. */
  const meant = (request) => { const folder = project.seen(request); return { folder, file: list?.folder === folder && list.listing === request.listing ? at(list.files, request.id) : undefined }; };

  return {
    async 'documents.load'(request) {
      const folder = project.seen(request);
      const signal = project.left();
      const { state, files: names, links, more } = await files.list(folder, { ...DOCUMENTS, signal });
      if (state !== 'read') return { state };
      isHere(signal);
      count += 1;
      [list, page] = [begun({ folder, listing: count, names, links }), null];
      return { state, listing: count, ...shownOf(list), count: names.length, more, links, folders: foldersOf(names), at: new Date().toISOString() };
    },
    /** Reads some more of the documents of the last list. The window asks until none is waiting. */
    async 'documents.look'(request) {
      const from = list;
      if (from?.folder !== project.seen(request) || from.listing !== request.listing) return { state: 'stale' };
      const next = await lookedOn(files, from, project.left());
      if (list !== from) return { state: 'stale' };
      list = next;
      return { state: 'read', ...shownOf(list) };
    },
    async 'documents.read'(request) {
      const { folder, file } = meant(request);
      if (!file) return { state: 'stale' };
      const { state, bytes, size = bytes?.length ?? null } = await files.read(folder, file);
      const { shown, links } = bytes ? pageOf(bytes, { format: formatOf(file), part: request.part ?? null }) : REFUSED(state);
      count += 1;
      page = { folder, reading: count, file, links };
      return { ...shown, reading: count, id: request.id, file, size };
    },
    async 'documents.open'(request) {
      const folder = project.seen(request);
      const link = page?.folder === folder && page.reading === request.reading ? at(page.links, request.link) : undefined;
      if (!link) return { outcome: 'stale' };
      if (link.kind === 'project') return inProject(files, { folder, from: page.file, address: link.address, list, signal: project.left() });
      return ['web', 'mail'].includes(link.kind) ? outside({ askToConfirm, openPage }, link) : { outcome: 'refused' };
    },
    async 'documents.show'(request) {
      const one = meant(request);
      return one.file ? shownInFolder(files, showFile, one) : { outcome: 'stale' };
    },
  };
}
