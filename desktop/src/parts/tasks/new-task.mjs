/** The form of the list for a task that is only on this computer. Its rules are in core/tasks/create.mjs, which the other form for a new task has too. */
import { EMPTY_DRAFT } from '../../core/tasks/create.mjs';

export { EMPTY_DRAFT, isDraft, localTask, problemsIn } from '../../core/tasks/create.mjs';

/** Whether the form, or the task it has just made, is in the place of the list. */
export const isCreating = ({ newTask }) => Boolean(newTask?.open || newTask?.made);

/** Whether closing the form for good would lose something that was typed. */
export const isTyped = ({ newTask }) => Object.keys(EMPTY_DRAFT).some((name) => (newTask?.draft?.[name] ?? '').trim() !== '');
