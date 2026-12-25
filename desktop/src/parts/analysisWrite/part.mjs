import { definePart } from '../../core/part.mjs';
import { plain } from '../../core/plain.mjs';
import { again, form } from './form.mjs';
import words from './words.mjs';

/** Which task it is, as far as it is known, and whether a first version is written or one is corrected. */
function headingOf({ task, analysisWrite }) {
  const view = analysisWrite?.view;
  const lead = task?.task ? ['analysisWrite.lead', { key: plain(task.task.key), title: plain(task.task.fields.title.read ?? '') }] : null;
  if (!view || view.isNew) return { title: ['analysisWrite.title'], lead };
  return { title: ['analysisWrite.title.correct'], lead };
}

/**
 * An analysis written by hand, without any AI (E-41 to E-45): the text, the conditions and what the task touches, in three tabs of one
 * draft. It is the draft of the part `analysis`, whose commands it asks (`analysis.form`, `analysis.fill`, `analysis.save`), so a paragraph
 * can be corrected there and a condition here. form.mjs says what `analysisWrite` is.
 */
export default definePart({
  id: 'analysisWrite', place: 'page', from: 'tasks', words, screen: () => import('./screen.jsx'),
  heading: headingOf,
  perProject: { analysisWrite: null },
  /** For half a second after a letter, and for as long as it cannot be saved. */
  unsaved: ({ analysisWrite }) => Boolean(analysisWrite?.dirty.length),
  onNews: { task: again },
  actions: form,
});
