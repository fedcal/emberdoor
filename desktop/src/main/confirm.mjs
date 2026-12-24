/** The dialog that takes a decision: drawn by the operating system, with Cancel as the default. */
export function createAskPerson({ dialog, window, translate }) {
  return async function askPerson({ promotion, decision, person, enforced, demo }) {
    const t = translate();
    const values = { version: promotion.version, from: t(`environment.${promotion.from}`), to: t(`environment.${promotion.to}`), tasks: promotion.tasks.join(', '), requestedBy: promotion.requestedBy, person };
    const { response } = await dialog.showMessageBox(window(), {
      type: 'warning',
      title: t(`confirm.${decision}.title`, values),
      message: t(`confirm.${decision}.title`, values),
      detail: [demo && t('confirm.demo'), t('confirm.detail', values), !enforced && t('confirm.not-enforced')].filter(Boolean).join('\n\n'),
      buttons: [t('confirm.cancel'), t(enforced ? `confirm.${decision}.button` : `confirm.${decision}.note`, values)],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    return response === 1;
  };
}
