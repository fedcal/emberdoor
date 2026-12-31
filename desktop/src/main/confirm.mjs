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

/** As many lines as leave the buttons in sight. Whoever has more says how many more there are. */
const MOST_LINES = 20;

/**
 * The dialog of the tasks, for every one of their parts: `{ title, lines, button, no }`, where the title, each line and the words of
 * the two buttons are `[key, values]`. `no` is the one that changes nothing, and is Cancel when nothing is said. The keys begin with `confirm.` and the name of the part: only those texts are beside
 * the main process in a package (scripts/slim.mjs). The values may come from outside, so each one is cleaned. A dialog that
 * cannot say everything it was given is not shown at all.
 */
export function createAskToConfirm({ dialog, window, translate }) {
  return async function askToConfirm({ title, lines = [], button, no = ['confirm.cancel'] }) {
    const t = translate();
    const say = ([key, values = {}]) => {
      const said = t(key, plainAll(values));
      if (!key.startsWith('confirm.') || said === key || [...t(key).matchAll(/\{(\w+)\}/g)].some(([, name]) => !Object.hasOwn(values, name))) throw new Error(`a dialog cannot say ${key}`);
      return said;
    };
    if (lines.length > MOST_LINES) throw new Error(`a dialog has at most ${MOST_LINES} lines`);
    const [message, word, stays, detail] = [say(title), say(button), say(no), lines.map(say).join('\n')];
    const { response } = await dialog.showMessageBox(window(), { type: 'warning', title: message, message, detail, buttons: [stays, word], defaultId: 0, cancelId: 0, noLink: true });
    return response === 1;
  };
}

/** The dialog that takes a decision:drawn by the operating system, with Cancel as the default. */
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

/** The few words that the app itself puts in the text of a task it sends, `key` being the task that this one is a part of, as people write it, or null. */
export function createIssueWords({ translate }) {
  return (key) => {
    const t = translate();
    return { conditions: t('issue.conditions'), partOf: key && t('issue.part-of', { key }) };
  };
}
