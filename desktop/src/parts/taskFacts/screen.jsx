import { useMemo, useState } from 'react';
import { plain } from '../../core/plain.mjs';
import { pageOf, PLATFORMS } from '../../core/tasks/page.mjs';
import { sayPeople } from '../../core/tasks/people.mjs';
import { canDivide } from '../../core/tasks/split.mjs';
import { placesIn, visibleLine, visibleText } from '../../core/tasks/suspect-text.mjs';
import { accountsOf } from '../../core/tasks/task.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Facts, Link, List, Message, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { cutAt, LongText, Sign, Timeline } from '../../ui/task-pieces.jsx';
import { laterOf, oldestFirst, valueOf } from './facts.mjs';
import { Suspect, SuspectMark } from './suspect.jsx';

/** The newest comments, seen without asking, and how much of a long one. */
const FIRST = 2;
const LONG = 600;

/** The task that is open, and what every piece here says it with. */
function useTask() {
  const { t, state: { task: { task, step, unread }, settings: { language } } } = useInterface();
  const platform = PLATFORMS[task.source.provider];
  return { task, step, unread, platform, call: sayPeople(t, visibleLine, accountsOf(task), task.names), isLocal: task.source.provider === 'local', time: (at) => when(at, language), say: (key, values) => t(`taskFacts.${key}`, { platform, ...values }) };
}

/** A card with a name of its own. */
function Piece({ id, title, children }) {
  return <Section id={`task-${id}`} title={title}>{children}</Section>;
}

const Unknown = () => <Sign sign="not-known">{useTask().say('unknown')}</Sign>;

/** A text from outside. `what` names it on the button that shows the rest of it. */
function Outside({ id, text, what }) {
  const { say } = useTask();
  return <LongText id={id} text={visibleText(text)} limit={LONG} more={say('more', { what })} less={say('less', { what })} />;
}

const TONES = { conflict: 'warning', 'to-send': 'info', 'not-known': 'unmeasured' };
/** The value of the platform, under one that the person wrote here. Which of the two stays is chosen elsewhere. */
function Changed({ value: { change, read }, children }) {
  const { say } = useTask();
  if (!change) return null;
  const there = read !== null && read.length > 0;
  return <Message tone={TONES[change]} body={<><Words>{say(`changed.${change}`)}</Words>{read === null && <Unknown />}{read !== null && !there && <Words>{say('changed.empty')}</Words>}{there && children()}</>} />;
}

/** One text, and the one of the platform where the person changed it. `empty` is what is said when nobody wrote it. */
function OneText({ id, value, what, empty }) {
  const { say } = useTask();
  return (
    <>
      {value.state === 'unknown' && <Unknown />}
      {value.state === 'empty' && <Words>{empty}</Words>}
      {value.state === 'emptied' && <Words>{say('emptied')}</Words>}
      {value.state === 'there' && <Outside id={`${id}-words`} text={value.value} what={what} />}
      <Changed value={value}>{() => <Outside id={`${id}-there`} text={value.read} what={say('side.read', { where: what })} />}</Changed>
    </>
  );
}

/** The heading of the page has the title of the platform, as `plain` gives it. Here it is again where that does not say all of it. */
function Title() {
  const { task, say } = useTask();
  const title = valueOf(task.fields.title);
  if (title.state === 'there' && !title.change && plain(title.value) === visibleText(title.value)) return null;
  return <Stack space="close"><Words strong>{say('name')}</Words><OneText id="task-title" value={title} what={say('name.whole')} empty={say('name.empty')} /></Stack>;
}

function Needed({ places }) {
  const { task, platform, isLocal, say } = useTask();
  return (
    <Piece id="text" title={say('text')}>
      <Suspect id="text" platform={platform} all={places} places={places.filter(({ place }) => place === 'title' || place === 'text')} />
      <Title />
      <OneText id="task-text" value={valueOf(task.fields.text)} what={say('text.whole')} empty={say('text.empty')} />
      {!isLocal && <Words quiet small>{say('text.from')}</Words>}
    </Piece>
  );
}

/** Conditions with their numbers, on one of the two sides. `marked` has those that are suspect, as they are shown: the same one can be on both sides. */
function Numbered({ id, texts, side, marked }) {
  const { say } = useTask();
  const what = (i) => { const where = say('condition.whole', { number: i + 1 }); return side ? say(`side.${side}`, { where }) : where; };
  return <List kind="numbers" items={texts.map((text, i) => ({ key: String(i), content: <><Outside id={`${id}-${i}`} text={text} what={what(i)} />{marked.has(visibleText(text)) && <Row><SuspectMark /></Row>}</> }))} />;
}

function Conditions({ places }) {
  const { task, platform, isLocal, say } = useTask();
  const conditions = valueOf(task.fields.conditions);
  const mine = places.filter(({ place }) => place === 'condition');
  const kind = conditions.state === 'none' && isLocal ? 'empty' : conditions.state;
  const marked = new Set(mine.map(({ found }) => found.shown));
  return (
    <Piece id="conditions" title={say('conditions')}>
      <Suspect id="conditions" platform={platform} all={places} places={mine} />
      {kind === 'unknown' && <Unknown />}
      {(kind === 'none' || kind === 'empty') && <Words>{say(`conditions.${kind}`)}</Words>}
      {kind === 'emptied' && <Words>{say('emptied')}</Words>}
      {kind === 'there' && <Numbered id="task-condition" texts={conditions.value} side={conditions.change && 'mine'} marked={marked} />}
      {kind === 'there' && <Words quiet small>{say('conditions.outcome')}</Words>}
      <Changed value={conditions}>{() => <Numbered id="task-condition-there" texts={conditions.read} side="read" marked={marked} />}</Changed>
    </Piece>
  );
}

function Later() {
  const { step, unread, say } = useTask();
  const later = laterOf(step, unread);
  if (later?.length === 0) return null;
  return (
    <Piece id="later" title={say('later')}>
      {later === null ? <><Unknown /><Words>{say('later.unknown')}</Words></> : <List kind="bullets" items={later.map((name) => ({ key: name, content: <Words>{say(`later.${name}`)}</Words> }))} />}
    </Piece>
  );
}

const asLine = (value, show = (one) => visibleLine(one)) => [value].flat().map(show).join(', ');

/** One short field of the platform. */
function Short({ field, empty, show }) {
  const { say } = useTask();
  const value = valueOf(field);
  const SAID = { empty: () => say(empty), emptied: () => say('emptied'), there: () => asLine(value.value, show) };
  return (
    <>
      {value.state === 'unknown' ? <Unknown /> : <Words>{SAID[value.state]()}</Words>}
      <Changed value={value}>{() => <Words>{asLine(value.read, show)}</Words>}</Changed>
    </>
  );
}

/** Opens the page of the platform. The name of the site is said before anything is pressed. */
function OpenPage({ id, word }) {
  const { session } = useInterface();
  const { task, say } = useTask();
  const page = pageOf(task);
  return page && <><Words quiet small>{say('open.where', { host: page.host })}</Words><Row><Link id={id} onPress={session.openTaskPage}>{say(word)}</Link></Row></>;
}

/** The names and labels of this piece. */
const SHORT = ['place', 'state', 'person', 'priority', 'milestone', 'label'];

/** Who has it, when it was read and the way to its page are at the top of the page. Here is who only where the two sides differ. */
function Where({ places }) {
  const { task: { source, fields }, task, platform, call, say } = useTask();
  const page = pageOf(task);
  const more = ['priority', 'milestone', 'labels'].filter((name) => fields[name]).map((name) => [say(`where.${name}`), <Short key={name} field={fields[name]} empty="where.empty" />]);
  return (
    <Piece id="where" title={say('where')}>
      <Suspect id="where" platform={platform} call={call} all={places} places={places.filter(({ place }) => SHORT.includes(place))} />
      <Facts pairs={[
        [say('where.place'), say('where.place.value', { place: visibleLine(source.place) })],
        [say('where.state'), <Short key="state" field={fields.state} empty="where.empty" />],
        ...(valueOf(fields.assignees).change ? [[say('where.people'), <Short key="people" field={fields.assignees} show={call} empty="where.people.empty" />]] : []),
        ...more,
        ...(page ? [[say('where.address'), <Code key="address">{page.address}</Code>]] : []),
      ]} />
    </Piece>
  );
}

function Comments({ places }) {
  const { task: { comments, readAt }, call, time, say } = useTask();
  const [whole, setWhole] = useState(false);
  const mine = places.filter(({ place }) => place === 'comment' || place === 'author');
  const isMarked = ({ index, author }) => mine.some((one) => (one.place === 'comment' ? one.index === index : one.by === author));
  // Those that are folded away are whole when somebody asks for them. The button is for those in sight.
  const read = oldestFirst(comments).map((one, i) => { const text = visibleText(one.text); return { ...one, text, start: i < comments.length - FIRST ? null : cutAt(text, LONG) }; });
  const items = read.map(({ id, index, author, at, text, start }) => ({
    key: `${index}-${id}`, when: time(at), title: call(author), text: whole ? text : start ?? text,
    ...(isMarked({ index, author }) && { tone: 'warning', word: say('suspect.mark') }),
  }));
  return (
    <Piece id="comments" title={say('comments')}>
      <Suspect id="comments" call={call} all={places} places={mine} />
      <Timeline id="task-comments" items={items} first={FIRST} earlier={say('comments.before', { count: items.length - FIRST })} none={say('comments.empty')} />
      {read.some(({ start }) => start) && <Link id="task-comments-whole" role="button" expanded={whole} onPress={() => setWhole(!whole)}>{say(whole ? 'comments.short' : 'comments.whole')}</Link>}
      <Words quiet small>{say('comments.who', { time: time(readAt) })}</Words>
      <OpenPage id="answer-task" word="comments.answer" />
    </Piece>
  );
}

/** A way to the page of slice W3, once it is there: `begin` is the action that says what for. */
function ToCreate({ id, begin, word }) {
  const { session, parts } = useInterface();
  const { task, say } = useTask();
  if (!parts.some((part) => part.id === 'taskCreate' && part.place)) return null;
  return <Row><Button id={id} onPress={() => { session[begin](task.id); return session.show('taskCreate'); }}>{say(word)}</Button></Row>;
}

function OnlyHere() {
  const { say } = useTask();
  return <Message id="only-here" tone="warning" body={<><Row><Badge tone="info">{say('local')}</Badge></Row><Words>{say('local.explain')}</Words><ToCreate id="send-task" begin="beginSending" word="send" /></>} />;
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
      {task.unread.length > 0 && <Message id="task-unread" tone="unmeasured">{say('unread', { names: asLine(task.unread) })}</Message>}
      <Suspect id="unread" all={places} places={places.filter(({ place }) => place === 'unread')} />
      <Panels>
        <Panel as="main"><Needed places={places} /><Conditions places={places} />{canDivide(task) && <ToCreate id="split-task" begin="beginSplit" word="split" />}<Later /></Panel>
        <Panel as="side">{isLocal ? <ForTheGroup /> : <><Where places={places} /><Comments places={places} /></>}</Panel>
      </Panels>
    </Stack>
  );
}
