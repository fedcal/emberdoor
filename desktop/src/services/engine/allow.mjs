/**
 * The yes to a permission: a dialog of the system, never the page (ADR-0014). The text in the dialog and the `shown` of the
 * answer come from one reading of the question. There is no "always".
 *
 * A dialog has room for a few lines, so a long question has several dialogs, one after the other, and the last one asks. A
 * line that is longer than a dialog shows goes on in the next one. Nothing is left out: what cannot all be shown cannot be allowed.
 */
import { CommandError } from '../../core/command-error.mjs';

const LONGEST_LINE = 150;
const LINES = 16;
/** A person can press through this many within the ten seconds in which the app opens no more than five (core/limit.mjs). */
export const MOST_PAGES = 5;

const cutIn = (text, size) => { const all = [...text]; return Array.from({ length: Math.max(1, Math.ceil(all.length / size)) }, (_, i) => all.slice(i * size, (i + 1) * size).join('')); };
const linesOf = ({ lines }) => lines.flatMap(({ name, text }) => cutIn(`${name}: ${text}`, LONGEST_LINE).map((part, i) => [i === 0 ? 'confirm.engine.allow.line' : 'confirm.engine.allow.rest', { text: part }]));

/** The dialogs of a question, in order. */
export function dialogsOf(question) {
  const lines = linesOf(question);
  const pages = Array.from({ length: Math.ceil(lines.length / LINES) }, (_, i) => lines.slice(i * LINES, (i + 1) * LINES));
  return pages.map((some, i) => ({
    title: ['confirm.engine.allow.title', { tool: question.tool }],
    lines: [...(pages.length > 1 ? [['confirm.engine.allow.part', { part: i + 1, parts: pages.length }]] : []), ...some, ...(i === pages.length - 1 ? [['confirm.engine.allow.once']] : [])],
    button: [i === pages.length - 1 ? 'confirm.engine.allow.button' : 'confirm.engine.allow.next'],
  }));
}

/** `answer(questionId, reply)` as the port has it. A yes without choices asks the person; `declined`: the question still waits. */
export function createAnswer({ engine, askToConfirm }) {
  return async (questionId, reply) => {
    if (reply?.allow !== true) return engine.answer(questionId, reply);
    const question = await engine.question(questionId);
    // The port refuses it, and says why.
    if (question?.about !== 'permission' || !question.whole || reply.shown !== question.print) return engine.answer(questionId, reply);
    const dialogs = dialogsOf(question);
    if (dialogs.length > MOST_PAGES) throw new CommandError('question-too-long');
    for (const dialog of dialogs) if (!await askToConfirm(dialog)) return 'declined';
    return engine.answer(questionId, { allow: true, shown: question.print });
  };
}
