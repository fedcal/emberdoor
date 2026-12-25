import { useMemo } from 'react';
import { plain } from '../../core/plain.mjs';
import { placesIn, visibleText } from '../../core/tasks/suspect-text.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Disclosure, Facts, Frame, Heading, List, Message, Panel, Panels, Row, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { LongText, Sign } from '../../ui/task-pieces.jsx';
import { laterOf, newestFirst, pageOf, valueOf } from './facts.mjs';
import { Suspect, SuspectMark } from './suspect.jsx';

/** The names of the platforms, the same in every language. */
const PLATFORMS = Object.freeze({ github: 'GitHub', jira: 'Jira' });
/** The newest comments, seen without asking. */
const FIRST = 5;

/** The task that is open, and what every piece here says it with. */
function useTask() {
  const { t, state: { task: { task, step, unread }, settings: { language } } } = useInterface();
  const platform = PLATFORMS[task.source.provider];
  return { task, step, unread, isLocal: task.source.provider === 'local', time: (at) => when(at, language), say: (key, values) => t(`taskFacts.${key}`, { platform, ...values }) };
}

/** A piece with a name of its own. */
function Piece({ id, title, children }) {
  return <Frame well role="group" labelledBy={`task-${id}`}><Heading level={3} id={`task-${id}`}>{title}</Heading>{children}</Frame>;
}

function Outside({ id, text }) {
  const { say } = useTask();
  return <LongText id={id} text={text === null ? null : visibleText(text)} more={say('more')} less={say('less')} unknown={say('unknown')} />;
}

/** The value of the platform, under one that the person wrote here. Which of the two stays is chosen elsewhere. */
function Changed({ value: { change, read }, children }) {
  const { say } = useTask();
  if (!change) return null;
  const nothing = read === null || read.length === 0;
  return <Message tone={change === 'conflict' ? 'warning' : 'info'} body={<><Words>{say(`changed.${change}`)}</Words>{nothing ? <Words>{say('changed.empty')}</Words> : children}</>} />;
}

function Needed({ places }) {
  const { task, isLocal, say } = useTask();
  const text = valueOf(task.fields.text);
  return (
    <Piece id="text" title={say('text')}>
      <Suspect id="text" all={places} places={places.filter(({ place }) => place === 'title' || place === 'text')} />
      {text.state === 'empty' ? <Words>{say('text.empty')}</Words> : <Outside id="task-text-words" text={text.value} />}
      <Changed value={text}><Outside id="task-text-there" text={text.read} /></Changed>
      {!isLocal && <Words quiet small>{say('text.from')}</Words>}
    </Piece>
  );
}

const conditionsIn = (id, texts, marked = []) => texts.map((text, i) => ({ key: `${i}-${text}`, content: <><Outside id={`${id}-${i}`} text={text} />{marked.includes(i) && <Row><SuspectMark /></Row>}</> }));

function Conditions({ places }) {
  const { task, isLocal, say } = useTask();
  const conditions = valueOf(task.fields.conditions);
  const mine = places.filter(({ place }) => place === 'condition');
  const kind = conditions.state === 'none' && isLocal ? 'empty' : conditions.state;
  return (
    <Piece id="conditions" title={say('conditions')}>
      <Suspect id="conditions" all={places} places={mine} />
      {kind === 'unknown' && <Sign sign="not-known">{say('unknown')}</Sign>}
      {(kind === 'none' || kind === 'empty') && <Words>{say(`conditions.${kind}`)}</Words>}
      {kind === 'there' && <List kind="numbers" items={conditionsIn('task-condition', conditions.value, conditions.change ? [] : mine.map(({ index }) => index))} />}
      {kind === 'there' && <Words quiet small>{say('conditions.outcome')}</Words>}
      <Changed value={conditions}><List kind="numbers" items={conditionsIn('task-condition-there', conditions.read ?? [])} /></Changed>
    </Piece>
  );
}

function Later() {
  const { step, unread, say } = useTask();
  const later = laterOf(step, unread);
  if (later?.length === 0) return null;
  return (
    <Piece id="later" title={say('later')}>
      {later === null ? <><Sign sign="not-known">{say('unknown')}</Sign><Words>{say('later.unknown')}</Words></> : <List kind="bullets" items={later.map((name) => ({ key: name, content: <Words>{say(`later.${name}`)}</Words> }))} />}
    </Piece>
  );
}

const asLine = (value) => plain([value].flat().join(', '));

/** One short field of the platform. */
function Short({ field, empty }) {
  const { say } = useTask();
  const value = valueOf(field);
  return (
    <>
      {value.state === 'unknown' ? <Sign sign="not-known">{say('unknown')}</Sign> : <Words>{value.state === 'empty' ? say(empty) : asLine(value.value)}</Words>}
      <Changed value={value}><Words>{asLine(value.read ?? '')}</Words></Changed>
    </>
  );
}

/** Opens the page of the platform. The name of the site is said before anything is pressed. */
function OpenPage({ id, word }) {
  const { session } = useInterface();
  const { task, say } = useTask();
  const page = pageOf(task);
  return page && <><Words quiet small>{say('open.where', { host: page.host })}</Words><Row><Button id={id} onPress={session.openTaskPage}>{say(word)}</Button></Row></>;
}

function Where() {
  const { task: { source, fields, readAt }, task, time, say } = useTask();
  const page = pageOf(task);
  const more = ['priority', 'milestone', 'labels'].filter((name) => fields[name]).map((name) => [say(`where.${name}`), <Short key={name} field={fields[name]} empty="where.empty" />]);
  return (
    <Piece id="where" title={say('where')}>
      <Facts pairs={[
        [say('where.place'), say('where.place.value', { place: plain(source.place) })],
        [say('where.state'), <Short key="state" field={fields.state} empty="where.empty" />],
        [say('where.people'), <Short key="people" field={fields.assignees} empty="where.people.empty" />],
        ...more,
        [say('where.read'), time(readAt)],
        ...(page ? [[say('where.address'), <Code key="address">{page.address}</Code>]] : []),
      ]} />
      <OpenPage id="open-task-page" word="open" />
    </Piece>
  );
}

function Comments({ places }) {
  const { task: { comments, readAt }, time, say } = useTask();
  const mine = places.filter(({ place }) => place === 'comment');
  const marked = mine.map(({ index }) => index);
  const items = newestFirst(comments).map(({ id, index, author, at, text }) => ({
    key: `${index}-${id}`,
    content: <><Words quiet small>{say('comments.by', { author: plain(author), time: time(at) })}</Words>{marked.includes(index) && <Row><SuspectMark /></Row>}<Outside id={`task-comment-${index}`} text={text} /></>,
  }));
  return (
    <Piece id="comments" title={say('comments')}>
      <Suspect id="comments" all={places} places={mine} />
      {items.length === 0 ? <Words>{say('comments.empty')}</Words> : <List kind="lines" items={items.slice(0, FIRST)} />}
      {items.length > FIRST && <Disclosure id="task-comments-before" title={say('comments.before', { count: items.length - FIRST })}><List kind="lines" items={items.slice(FIRST)} /></Disclosure>}
      <Words quiet small>{say('comments.who', { time: time(readAt) })}</Words>
      <OpenPage id="answer-task" word="comments.answer" />
    </Piece>
  );
}

function OnlyHere() {
  const { say } = useTask();
  return <Message id="only-here" tone="warning" body={<><Row><Badge tone="info">{say('local')}</Badge></Row><Words>{say('local.explain')}</Words></>} />;
}

function ForTheGroup() {
  const { say } = useTask();
  return <Piece id="group" title={say('group')}><Words>{say('group.explain')}</Words><List kind="bullets" items={['person', 'question', 'yes'].map((name) => ({ key: name, content: <Words>{say(`group.${name}`)}</Words> }))} /></Piece>;
}

export default function TaskFacts() {
  const { task, isLocal, say } = useTask();
  const places = useMemo(() => placesIn(task), [task]);
  return (
    <Stack>
      {isLocal && <OnlyHere />}
      {task.unread.length > 0 && <Message id="task-unread" tone="unmeasured">{say('unread', { names: task.unread.map(plain).join(', ') })}</Message>}
      <Panels>
        <Panel as="main"><Needed places={places} /><Conditions places={places} /><Later /></Panel>
        <Panel as="side">{isLocal ? <ForTheGroup /> : <><Where /><Comments places={places} /></>}</Panel>
      </Panels>
    </Stack>
  );
}
