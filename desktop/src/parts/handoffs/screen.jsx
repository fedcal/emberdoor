import { keyOf } from '../../core/engine/handoffs.mjs';
import { nameOf } from '../../core/engine/places.mjs';
import { plain } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { InTurns } from '../../ui/document.jsx';
import { Badge, Button, Choice, Code, ExampleNote, Link, Message, OpenProject, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { TaskPlace, useIsThere } from '../../ui/room.jsx';
import { Line, PageState, Timeline } from '../../ui/task-pieces.jsx';
import { namesOf, Paper, Passage, Reasons, useTitle } from './paper.jsx';
import { chosenOf, tasksOf } from './part.mjs';

const nameIn = (file) => file.split('/').at(-1);

/** One of the passages. Its arrow is for the eye: who hears the page is told from whom and to whom. */
function One({ passage, isOpen }) {
  const { t, session } = useInterface();
  const titleOf = useTitle();
  const { file, number, from, to } = passage;
  const [giver, taker] = [nameOf(from), namesOf(to, t)];
  const way = <Words quiet small meaning={{ language: 'en' }}>{t('handoffs.from-to', { from: giver, to: taker })}</Words>;
  const under = <Stack space="tight"><Words quiet small>{t('handoffs.number', { number })}</Words></Stack>;
  const end = isOpen ? <Badge tone="info">{t('handoffs.opened')}</Badge> : <Button id={`passage-${nameIn(file).slice(0, -'.json'.length)}`} name={t('handoffs.open.name', { number, title: titleOf(passage) })} onPress={() => session.openHandoff(file)}>{t('handoffs.open')}</Button>;
  return <Line title={<><Words strong>{titleOf(passage)}</Words>{way}</>} under={under} end={end} />;
}

function All({ handoffs: { passages, paper } }) {
  const { t } = useInterface();
  if (passages.length === 0) return null;
  return <Section id="all-passages" title={t('handoffs.all')}><InTurns kind="lines" items={passages.map((passage) => ({ key: passage.file, content: <One passage={passage} isOpen={paper?.file === passage.file} /> }))} /></Section>;
}

function Unverified({ files }) {
  const { t } = useInterface();
  if (files.length === 0) return null;
  const items = files.map(({ file, reason, why }) => ({ key: file, content: <><Code>{file}</Code><Badge tone="unmeasured">{t(`handoffs.refused.${reason}`)}</Badge><Reasons id={`why-${nameIn(file)}`} why={why} /></> }));
  return <Section id="unverified" title={t('handoffs.unverified')}><Words>{t('handoffs.unverified.explain')}</Words><InTurns kind="lines" items={items} /></Section>;
}

const partsIn = (parts, t) => parts.map((part) => t(`handoffs.part.${part}`)).join(', ');
const saidOf = ({ kind, parts }, t) => (kind !== 'form' ? t(`handoffs.returned.${kind}`) : parts.length > 0 ? t('handoffs.returned.form', { parts: partsIn(parts, t) }) : t('handoffs.returned.form.unnamed'));

/** One that did not pass: why, how often, and what is next. The person is called only when it is their turn. */
function Returned({ returned, id }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const isThere = useIsThere();
  const { by, times, why, next, moments } = returned;
  const calls = next === 'person';
  const items = moments.map((one, i) => ({ key: i, tone: 'warning', word: t('handoffs.returned.at'), when: one.at ? when(one.at, language) : t('handoffs.not-known'), title: t(`handoffs.moment.${one.kind}`), text: one.parts.length > 0 ? partsIn(one.parts, t) : null }));
  return (
    <Section id={id} calls={calls} title={by ? t('handoffs.returned.title', { name: nameOf(by) }) : t('handoffs.returned.nobody')} badge={<Badge tone="warning">{t('handoffs.returned')}</Badge>}>
      <Words>{saidOf(returned, t)}</Words>
      <Words quiet>{times > 1 ? t('handoffs.returned.times', { count: times }) : t('handoffs.returned.once')}</Words>
      <Words strong>{t(`handoffs.next.${next}`)}</Words>
      {calls && isThere('talk') && <Row><Button id="handoffs-talk" primary onPress={() => session.show('talk')}>{t('handoffs.returned.talk')}</Button></Row>}
      {times > 1 && <Timeline id={`${id}-times`} items={items} first={items.length} />}
      <Reasons id={`${id}-why`} why={why} />
    </Section>
  );
}

function Ways() {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  return <Row>{['workspace', 'trace', 'engineCheck'].filter(isThere).map((id) => <Link key={id} id={`from-handoffs-${id}`} onPress={() => session.show(id)}>{t(`handoffs.to.${id}`)}</Link>)}</Row>;
}

function None() {
  const { t, session } = useInterface();
  const team = useIsThere()('team') && <Button id="see-team" onPress={() => session.show('team')}>{t('handoffs.none.team')}</Button>;
  return <PageState id="no-passage" kind="empty" level={2} title={t('handoffs.none')} actions={team}>{t('handoffs.none.explain')}</PageState>;
}

/** The list could not be read again: what is on the page is as old as it says. */
function Missed({ handoffs: { missed, at }, again }) {
  const { t, state: { settings: { language } } } = useInterface();
  if (!missed) return null;
  return <Message id="handoffs-missed" tone="unmeasured" role="status" body={<><Words strong>{t('handoffs.missed')}</Words><Words>{t('handoffs.missed.since', { time: when(at, language, 'hour'), why: t(`handoffs.why.${missed}`) })}</Words><Row>{again}</Row></>} />;
}

function Read({ handoffs, again }) {
  const { t } = useInterface();
  const { passages, unverified, returned, unread, paper } = handoffs;
  return (
    <>
      <Missed handoffs={handoffs} again={again} />
      {returned.map((one, i) => <Returned key={i} id={`returned-${i}`} returned={one} />)}
      {unread > 0 && <Message id="handoffs-unread" tone="unmeasured">{t('handoffs.unread', { count: unread })}</Message>}
      {passages.length === 0 && <None />}
      <Panels>
        {paper && <Panel as="main"><Paper key={paper.file} paper={paper} /></Panel>}
        <Panel as={paper ? 'side' : 'main'}><All handoffs={handoffs} />{paper && <Passage paper={paper} />}<Unverified files={unverified} /></Panel>
      </Panels>
      {!handoffs.missed && <Row>{again}</Row>}
    </>
  );
}

function WhichTask({ tasks, chosen }) {
  const { t, session } = useInterface();
  if (tasks.length < 2) return null;
  return <Choice inSight={tasks.length < 6} name="handoffs-task" label={t('handoffs.task')} value={chosen} options={tasks.map((id) => ({ value: id, text: plain(keyOf(id)) }))} onChange={(task) => session.chooseHandoffs({ task })} />;
}

function Content({ handoffs }) {
  const { t, session } = useInterface();
  const again = <Button id="read-handoffs" onPress={session.readHandoffs}>{t('handoffs.again')}</Button>;
  if (!handoffs || handoffs.state === 'reading') return <PageState id="handoffs-reading" kind="loading" shape="lines" level={2} title={t('handoffs.reading')} />;
  if (handoffs.state === 'not-read') return <PageState id="handoffs-failed" kind="error" level={2} title={t('handoffs.failed')} kept={t('handoffs.failed.kept')} actions={again}>{t(`handoffs.why.${handoffs.reason}`)}</PageState>;
  return <Read handoffs={handoffs} again={again} />;
}

export default function HandoffsScreen() {
  const { t, session, state } = useInterface();
  const { project, example, handoffs } = state;
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  const chosen = chosenOf(state);
  if (chosen === null) return <><PageState id="handoffs-no-task" kind="empty" level={2} title={t('handoffs.no-task')} actions={<Button id="choose-task" primary onPress={() => session.show('tasks')}>{t('handoffs.no-task.choose')}</Button>}>{t('handoffs.no-task.explain')}</PageState><Ways /></>;
  return (
    <>
      <TaskPlace taskId={chosen} />
      <WhichTask tasks={tasksOf(state)} chosen={chosen} />
      <Content handoffs={handoffs} />
      <Ways />
    </>
  );
}
