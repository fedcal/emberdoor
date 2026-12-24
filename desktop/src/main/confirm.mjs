import { plainAll } from '../core/plain.mjs';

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
