import { firstOf } from '../core/first-of.mjs';
import { plainAll } from '../core/plain.mjs';

/** As many names as leave the buttons of the question in sight. */
const MOST_NAMES = 10;
function named(t, key, names) {
  const { first, more } = firstOf(names, MOST_NAMES);
  return names.length > 0 && t(key, { names: [...plainAll(first), ...(more > 0 ? [t('form.more', { count: more })] : [])].join('\n') });
}

/**
 * Asked when the window closes over changes that are not saved. Whoever closes waits for the answer, so this
 * dialog holds the app until it has one; staying is what Enter and Escape do.
 */
export function createMayLeave({ dialog, translate }) {
  return function mayLeave(window) {
    const t = translate();
    const text = { title: t('app.unsaved'), message: t('app.unsaved'), detail: t('app.unsaved.explain'), buttons: [t('app.unsaved.stay'), t('app.unsaved.leave')] };
    return dialog.showMessageBoxSync(window, { type: 'warning', ...text, defaultId: 0, cancelId: 0, noLink: true }) === 1;
  };
}

/**
 * Asked before the delivery file of a project is written: drawn by the operating system, with Cancel as the default.
 * It says by itself what would happen, whatever the page behind it shows.
 */
export function createAskToWrite({ dialog, window, translate }) {
  return async function askToWrite({ name, file, creates, added, removed, places = [], lost }) {
    const t = translate();
    const title = t(creates ? 'form.confirm.new' : 'form.confirm', plainAll({ name }));
    const { response } = await dialog.showMessageBox(window(), {
      type: 'warning',
      title,
      message: title,
      detail: [plainAll(file), t('form.confirm.size', { added, removed }), named(t, 'form.confirm.places', places), named(t, 'form.confirm.lost', lost.map((one) => one.name))].filter(Boolean).join('\n\n'),
      buttons: [t('confirm.cancel'), t(creates ? 'form.confirm.create' : 'form.confirm.write')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    return response === 1;
  };
}

/** The dialog that takes a decision: drawn by the operating system, with Cancel as the default. */
export function createAskPerson({ dialog, window, translate }) {
  return async function askPerson({ promotion, decision, person, demo }) {
    const t = translate();
    const { version, from, to, tasks, requestedBy } = promotion;
    // The dialog has only plain text, so all of it is cleaned, and after it was put together.
    const values = plainAll({ version, from, to, tasks: tasks.join(', '), requestedBy, person });
    const { response } = await dialog.showMessageBox(window(), {
      type: 'warning',
      title: t(`confirm.${decision}.title`, values),
      message: t(`confirm.${decision}.title`, values),
      detail: [demo && t('confirm.demo'), t('confirm.detail', values), t('confirm.not-enforced')].filter(Boolean).join('\n\n'),
      buttons: [t('confirm.cancel'), t(`confirm.${decision}.note`, values)],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    return response === 1;
  };
}
