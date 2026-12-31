/** What both pages of this part are made of. */
import { commandFor, splitKey, toolOf } from '../../core/tasks/jira-link.mjs';
import { dayWordOf, when } from '../../core/when.mjs';
import { Button, Code, Frame, Row, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';
import { textOf } from './page.mjs';

export function useSay() {
  const { t } = useInterface();
  return (key, values) => t(textOf(key), values);
}

/** A time as people say it: `Today at 10:24`. */
export function useDay() {
  const { state: { settings: { language } } } = useInterface();
  const say = useSay();
  return (iso) => say(`at.${dayWordOf(iso, new Date())}`, { time: when(iso, language, 'hour'), day: when(iso, language) });
}

/** The same words where a sentence begins. */
export const atStart = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

/** The one thing to do next. `why` is the reason in words when it cannot be done yet. */
export function Next({ id, text, explain, why, starts, onPress }) {
  const say = useSay();
  return (
    <Frame role="region" labelledBy={`${id}-step`} calls space="tight">
      <Line title={<Words id={`${id}-step`} quiet small>{say('next')}</Words>} under={<Words>{explain}</Words>}
        end={<Row><Button id={id} primary disabled={Boolean(why)} starts={starts} onPress={onPress}>{text}</Button></Row>} />
      {why && <Words quiet>{why}</Words>}
    </Frame>
  );
}

export function OpenAtlassian() {
  const { session } = useInterface();
  const say = useSay();
  return <Row><Button id="open-atlassian" onPress={session.openAtlassian}>{say('atlassian')}</Button></Row>;
}

/** How to take the key away too: the app cannot, because it never had it. */
export function Clear({ was: { email, key }, platform }) {
  const say = useSay();
  const { place, name } = splitKey(key);
  if (place === 'env') return <Words>{say('gone.env', { name })}</Words>;
  const command = commandFor('clear', { platform, email, key });
  if (!command) return <Words>{say('gone.odd', { name, tool: toolOf(platform).words.tool })}</Words>;
  return <><Words>{say('gone.store')}</Words><Code framed>{command}</Code></>;
}
