const LONGEST = 200;
/**
 * The dialog has only plain text, so what the cycle says could pretend to be a line of ours. Characters that
 * are not seen, start a line or turn the text around are shown as a mark, and long text is cut.
 */
export const plain = (text) => {
  const seen = [...String(text).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '\uFFFD')];
  return seen.length > LONGEST ? `${seen.slice(0, LONGEST).join('')}…` : seen.join('');
};

/** The dialog that takes a decision: drawn by the operating system, with Cancel as the default. */
export function createAskPerson({ dialog, window, translate }) {
  return async function askPerson({ promotion, decision, person, demo }) {
    const t = translate();
    const values = { version: plain(promotion.version), from: t(`environment.${promotion.from}`), to: t(`environment.${promotion.to}`), tasks: plain(promotion.tasks.join(', ')), requestedBy: plain(promotion.requestedBy), person: plain(person) };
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
