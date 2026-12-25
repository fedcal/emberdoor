/** What every piece of this panel says things with. What a platform or a person wrote is drawn as text, with the characters that are not seen by their number. */
import { plain } from '../../core/plain.mjs';
import { visibleLine, visibleText } from '../../core/tasks/suspect-text.mjs';
import { when } from '../../core/when.mjs';
import { List, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { cutFrom, LongText, Sign } from '../../ui/task-pieces.jsx';
import { syncOf } from './part.mjs';

/** The names of the platforms, the same in every language. */
const PLATFORMS = Object.freeze({ github: 'GitHub', jira: 'Jira' });

export function useSync() {
  const { t, session, state } = useInterface();
  const { task: { id, task }, settings: { language } } = state;
  const sync = syncOf(state, id);
  const platform = PLATFORMS[task.source.provider];
  const say = (key, values) => t(`taskSync.${key}`, { platform, ...values });
  return {
    ...sync, session, task, platform, say,
    time: (at) => when(at, language),
    field: (name) => say(`field.${name}`),
    /** Why the platform was not read or written, in the words of the page of a task. */
    why: ({ reason, detail }) => [reason && t(`task.write.reason.${reason}`), detail && t(`task.write.detail.${detail}`)].filter(Boolean).join(' '),
    historyNotRead: () => t('task.write.history-not-read'),
  };
}

/** Two people can have the same name, so a person is always shown with their account. */
export const personOf = (names, id) => (Object.hasOwn(names, id) ? `${plain(names[id])} (${visibleLine(id)})` : visibleLine(id));

/** The number of the first character in which two texts differ, as they are shown; 0 when they are not two texts. */
export function differFrom(one, other) {
  if (typeof one !== 'string' || typeof other !== 'string') return 0;
  const [here, there] = [one, other].map((text) => Array.from(visibleText(text)));
  const at = here.findIndex((sign, i) => sign !== there[i]);
  return at < 0 ? here.length : at;
}

/** Said when two long texts are the same at the beginning, so that what is shown is not taken for all there is before. */
export function SameBeginning({ id, values, from }) {
  const { say } = useSync();
  return values.some((value) => typeof value === 'string' && cutFrom(visibleText(value), from) > 0) ? <Words quiet small id={`${id}-from`}>{say('same-beginning')}</Words> : null;
}

/** One value of a field: null is one that nobody knows, and an empty one is said. A list has a line for each of its things. `from`: as in LongText. */
export function Value({ id, name, value, what, from }) {
  const { view, say } = useSync();
  if (value === null) return <Sign sign="not-known">{say('unknown')}</Sign>;
  if (value.length === 0) return <Words quiet>{say('nothing')}</Words>;
  if (!Array.isArray(value)) return <LongText id={id} text={visibleText(value)} from={from} more={say('more', { what })} less={say('less', { what })} />;
  return <List kind="bullets" items={value.map((one, i) => ({ key: String(i), content: <Words>{name === 'assignees' ? personOf(view.names, one) : visibleText(one)}</Words> }))} />;
}
