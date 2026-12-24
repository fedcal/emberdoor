/**
 * The form on the delivery file, on the computer's side. The window sends what was typed, never a text to write: the
 * new text is made here, from the file as it was read. It is written once, for the last difference that was shown, and
 * only after the person said so in a dialog that the window cannot answer.
 *
 * Every request names the project that the page shows, and the difference keeps the folder and the text it was made
 * from. Another project, or another text on the disk, and nothing is written.
 */
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { DELIVERY_FILE } from '../../core/delivery-file.mjs';
import { closedForm, openForm } from '../../core/delivery-form.mjs';
import { reviewOf } from '../../core/delivery-review.mjs';

/** The form on what is on the disk now, and the text it was made from. */
async function readWith(writer, folder) {
  let found;
  try { found = await writer.read(folder); } catch { return { form: closedForm('failed'), text: null }; }
  if (found.problem) return { form: closedForm('unreadable', { code: found.problem, line: null, field: null }), text: null };
  return { form: openForm(found.text), text: found.text };
}

/** A disk that says no is said in the window; the reason goes to the output of the app, without a path. */
async function writeWith(writer, { folder, before, next }) {
  try { return await writer.write(folder, before, next); } catch (error) {
    console.error(`config.write: ${error.name}: ${error.code ?? 'no code'}`);
    throw new CommandError('not-written');
  }
}

export function formCommands({ project, delivery, writer, askToWrite }) {
  /** What was read last, `{ folder, text }`, and the last difference, `{ id, folder, before, next, size }`. */
  let opened = null;
  let shown = null;
  let count = 0;

  async function read(folder) {
    [opened, shown] = [null, null];
    const { form, text } = await readWith(writer, folder);
    if (form.draft) opened = { folder, text };
    return form;
  }

  async function review(request) {
    shown = null;
    const folder = project.seen(request);
    if (opened?.folder !== folder) throw new CommandError('not-open');
    const { text } = opened;
    const { errors, next, review: difference } = reviewOf(text, request.draft);
    if (errors.length > 0) return { outcome: 'wrong', errors };
    const now = await writer.read(folder);
    if (now.problem !== null || now.text !== text) return { outcome: 'changed' };
    if (!difference) return { outcome: 'nothing' };
    count += 1;
    const { creates, added, removed, lost } = difference;
    shown = { id: count, folder, before: text, next, size: { creates, added, removed, lost } };
    return { outcome: 'shown', review: { id: count, ...difference } };
  }

  /** The difference that `request` names, when it is still the last one and its project is still the open one. */
  function need(request, asked = shown) {
    const folder = project.seen(request);
    if (!asked || asked !== shown || request.id !== asked.id || asked.folder !== folder) throw new CommandError('not-reviewed');
    return asked;
  }

  async function write(request) {
    const asked = need(request);
    if (!await askToWrite({ name: path.basename(asked.folder), file: path.join(asked.folder, DELIVERY_FILE), ...asked.size })) return { outcome: 'cancelled' };
    // The question may have been there for long.
    need(request, asked);
    shown = null;
    const outcome = await writeWith(writer, asked);
    if (outcome === 'changed') return { outcome };
    return { outcome, form: await read(asked.folder), delivery: await delivery.read(asked.folder) };
  }

  return { 'config.open': async (request) => read(project.seen(request)), 'config.review': review, 'config.write': write };
}
