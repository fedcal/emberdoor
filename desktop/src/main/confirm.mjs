import { plainAll } from '../core/plain.mjs';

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
