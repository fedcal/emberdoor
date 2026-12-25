/**
 * The form on the delivery file, on the computer's side. The window sends what was typed, never a text to write: the
 * new text is made here, from the file as it was read. It is written once, for the last difference that was shown, and
 * only after the person said so in a dialog that the window cannot answer.
 *
 * Every request names the project that the page shows, and the difference keeps the project, the folder that held its
 * state and the text it was made from. When one of them is another by now, nothing is written.
 */
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { firstOf } from '../../core/first-of.mjs';
import { DELIVERY_NAME, UNREAD } from '../../core/delivery-file.mjs';
import { closedForm, openForm } from '../../core/delivery-form.mjs';
import { reviewOf } from '../../core/delivery-review.mjs';

/** The form on what is on the disk now, with the names of the folders, and the text it was made from. */
async function readWith(writer, folder) {
  const { folder: usual, other: none } = UNREAD;
  let found;
  try { found = await writer.read(folder); } catch { return { form: { ...closedForm('failed'), folder: usual, other: none }, text: null }; }
  const { text, problem, folder: inside, other } = found;
  const form = problem ? closedForm('unreadable', { code: problem, line: null, field: null }) : openForm(text);
  return { form: { ...form, folder: inside, other }, text };
}

/** What the page is given of a long difference: it stops when it has to draw tens of thousands of lines. */
const MOST_LINES = 2_000;
const MOST_LOST = 200;
function forPage({ lines, lost, ...review }) {
  const [shown, gone] = [firstOf(lines, MOST_LINES), firstOf(lost, MOST_LOST)];
  return { ...review, lines: shown.first, linesMore: shown.more, lost: gone.first, lostMore: gone.more };
}

/** A disk that says no is said in the window; the reason goes to the output of the app, without a path. */
async function writeWith(writer, { folder, inside, before, next }) {
  try { return await writer.write(folder, { folder: inside, before, next }); } catch (error) {
    if (error instanceof CommandError) throw error;
    console.error(`config.write: ${error.name}: ${error.code ?? 'no code'}`);
    throw new CommandError('not-written');
  }
}

export function formCommands({ project, delivery, writer, askToWrite }) {
  /** What was read last, `{ folder, inside, text }`, and the last difference, `{ id, folder, inside, before, next, size }`. */
  let opened = null;
  let shown = null;
  let count = 0;

  async function read(folder) {
    [opened, shown] = [null, null];
    const { form, text } = await readWith(writer, folder);
    if (form.draft) opened = { folder, inside: form.folder, text };
    return form;
  }

  async function review(request) {
    shown = null;
    const folder = project.seen(request);
    if (opened?.folder !== folder) throw new CommandError('not-open');
    const { inside, text } = opened;
    const { errors, errorsMore, next, places, review: difference } = reviewOf(text, request.draft);
    if (errors.length > 0) return { outcome: 'wrong', errors, errorsMore };
    const now = await writer.read(folder);
    if (now.problem !== null || now.folder !== inside || now.text !== text) return { outcome: 'changed' };
    if (!difference) return { outcome: 'nothing' };
    count += 1;
    const { creates, added, removed, lost } = difference;
    shown = { id: count, folder, inside, before: text, next, size: { creates, added, removed, places, lost } };
    return { outcome: 'shown', review: { id: count, ...forPage(difference) } };
  }

  /** The difference that `request` names, when it is still the last one and its project is still the open one. */
  function need(request, asked = shown) {
    const folder = project.seen(request);
    if (!asked || asked !== shown || request.id !== asked.id || asked.folder !== folder) throw new CommandError('not-reviewed');
    return asked;
  }

  async function write(request) {
    const asked = need(request);
    if (!await askToWrite({ name: path.basename(asked.folder), file: path.join(asked.folder, asked.inside, DELIVERY_NAME), ...asked.size })) return { outcome: 'cancelled' };
    // The question may have been there for long.
    need(request, asked);
    shown = null;
    const outcome = await writeWith(writer, asked);
    if (outcome === 'changed') return { outcome };
    return { outcome, form: await read(asked.folder), delivery: await delivery.read(asked.folder) };
  }

  return { 'config.open': async (request) => read(project.seen(request)), 'config.review': review, 'config.write': write };
}
