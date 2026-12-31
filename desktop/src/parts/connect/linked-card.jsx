/**
 * The card of a platform that has a page of its own to connect it (B-01, the card of Jira): how the connection is, as far as this
 * computer knows, and the one thing to do next. The words are those of the part that has the page, and so is `card`, how it looks:
 * this file is in every package, and that part is not. To show it asks nobody.
 */
import { useEffect } from 'react';
import { dayWordOf, when } from '../../core/when.mjs';
import { useConfigField } from '../../ui/config-link.jsx';
import { Badge, Button, Code, Facts, Frame, Heading, Link, Row, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const TONES = { connected: 'success', trouble: 'danger' };
const atStart = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

function useWords(id) {
  const { t, state: { settings: { language } } } = useInterface();
  const say = (key, values) => t(`${id}.${key}`, values);
  const day = (iso) => say(`at.${dayWordOf(iso, new Date())}`, { time: when(iso, language, 'hour'), day: when(iso, language) });
  return { say, day };
}

/** The sentence under the word. What was not drawn is said with the sentences of the page. */
function whyOf({ card, why, said }, { say, day }) {
  const { state, last, answeredAt } = said;
  const at = last && last.state !== 'not-read' ? last.at : answeredAt;
  const lastly = at ? ` ${say(dayWordOf(at, new Date()) === 'day' ? 'card.last.day' : 'card.last', { day: day(at) })}` : '';
  if (state === 'not-on-windows') return say('windows.title');
  if (card === 'connected') return last.name ? say('card.connected.why', { name: last.name, day: day(last.at) }) : say('card.connected.unnamed', { day: day(last.at) });
  if (card === 'trouble') return `${why === 'refused' ? say('card.refused', { day: atStart(day(last.at)) }) : `${say(`${why}.title`)}.`} ${say('card.stay')}`;
  if (card !== 'unchecked') return say(`card.${card}.why`);
  if (why) return `${say(`${why}.title`)}.${lastly}`;
  const isOld = !last && at && dayWordOf(at, new Date()) !== 'today';
  return `${say(isOld ? 'card.unchecked.why' : 'card.unchecked.who')}${lastly}`;
}

/** Where the project keeps its tasks, as its file says, and the way to those fields. */
function Where({ id, said: { site, project }, say }) {
  const toField = useConfigField();
  if (!site) return null;
  return (
    <Frame well>
      <Heading level={4}>{say('card.file')}</Heading>
      <Facts pairs={[[say('site'), <Code key="site">{site}</Code>], ...(project ? [[say('project'), <Code key="project">{project}</Code>]] : [])]} />
      <Row><Link id={`complete-${id}`} name={say('card.fields.name')} onPress={() => toField('tracker.site')}>{say('card.fields')}</Link></Row>
    </Frame>
  );
}

function Next({ id, card, why, said, say }) {
  const { session } = useInterface();
  if (card === 'absent') {
    return (
      <>
        <Button id={`next-${id}`} onPress={() => session.show('config')}>{say('card.absent.do')}</Button>
        {said.others && <Button id={`others-${id}`} name={say('card.others.name')} onPress={() => session.show(id)}>{say('card.others.do')}</Button>}
      </>
    );
  }
  // Asking again helps when nobody answered. For the rest the page says what to do.
  if (card === 'unchecked' && (!why || why === 'silent')) return <Button id={`next-${id}`} primary name={say('card.unchecked.name')} starts={`${id}.check`} onPress={session.checkJira}>{say('card.unchecked.do')}</Button>;
  const what = card === 'unchecked' ? 'trouble' : card;
  return <Button id={`next-${id}`} primary={what !== 'connected'} name={what === 'connected' ? say('card.connected.name') : undefined} onPress={() => session.show(id)}>{say(`card.${what}.do`)}</Button>;
}

/**
 * `children` is what every card has: the button of the guide, and the guide. `written`, when it is given, takes the place of what the file says:
 * fields that are still to write, or that are in the form and not in the file.
 */
export function LinkedCard({ id, name, summary, toggle, written, children }) {
  const { t, session, state: { jiraLink, project } } = useInterface();
  const words = useWords(id);
  const { say } = words;
  // Another page may have asked in the meantime. This reads only what is known here.
  useEffect(() => { session.readJira(); }, [session, project?.path]);
  const said = jiraLink?.said;
  const isKnown = Boolean(said) && said.state !== 'failed';
  const now = isKnown ? { ...jiraLink.card, said } : { card: 'unread' };
  return (
    <Frame role="article" labelledBy={`platform-${id}`} data={{ platform: id, connection: now.card }}>
      <Heading level={3} id={`platform-${id}`}>{name}</Heading>
      {isKnown && <Row><Badge tone={TONES[now.card] ?? 'neutral'}>{say(`card.${now.card}`)}</Badge></Row>}
      {isKnown && <Words>{whyOf(now, words)}</Words>}
      {said?.state === 'failed' && <Words tone="warning">{t(`error.${said.error}`)}</Words>}
      <Words quiet>{summary}</Words>
      {written ?? (isKnown && <Where id={id} said={said} say={say} />)}
      <Row>{isKnown && <Next id={id} {...now} say={say} />}{toggle}</Row>
      {children}
    </Frame>
  );
}
