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

async function outlinesOf(files, folder, names, signal) {
  const outlines = [];
  for (const [id, file] of names.entries()) {
    if (signal.aborted) throw new CommandError('other-project');
    const { bytes } = await files.read(folder, file, LARGEST);
    outlines.push({ id, file, ...(bytes ? outlineOf(bytes, file) : { title: null, wasRead: false, documents: [], code: [] }) });
  }
  return outlines;
}

/** The groups of the documents that are listed. git is asked only about the files that they name. */
async function sorted(files, folder, listed, signal) {
  const outlines = await outlinesOf(files, folder, listed.files, signal);
  const named = await files.known(folder, once(outlines.flatMap(({ documents, code }) => [...documents, ...code])), { signal });
  const tracked = named && new Set([...named, ...listed.files, ...listed.links]);
  const dates = await files.history(folder, once([...listed.files, ...outlines.flatMap(({ code }) => code.filter((one) => named?.has(one)))]), { signal });
  if (signal.aborted) throw new CommandError('other-project');
  return { ...groupsOf({ outlines, tracked, dates }), history: tracked !== null && dates !== null };
}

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
      const groups = await sorted(files, folder, { files: names, links }, signal);
      count += 1;
      [list, page] = [{ folder, listing: count, files: names, links }, null];
      return { state, listing: count, ...groups, count: names.length, more, links, folders: foldersOf(names), at: new Date().toISOString() };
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
    /** Shows the file in its folder. It opens nothing: a page of HTML opened in a browser could ask for anything. */
    async 'documents.show'(request) {
      const { folder, file } = meant(request);
      if (!file) return { outcome: 'stale' };
      const { state } = await files.read(folder, file, 0);
      if (!['read', 'too-large'].includes(state)) return { outcome: state };
      await showFile(path.join(folder, ...file.split('/')));
      return { outcome: 'shown' };
    },
  };
}
