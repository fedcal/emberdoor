import { useEffect } from 'react';
import { Button, Frame, Heading, List, Message, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState, TaskList } from '../../ui/task-pieces.jsx';
import { Conflicts, Left } from './conflicts.jsx';
import { OpenWrites, Result, Review, ToSend } from './sending.jsx';
import { differFrom, SameBeginning, useSync, Value } from './values.jsx';

function Again({ word = 'again' }) {
  const { session, say } = useSync();
  return <Row><Button id="sync-read" starts="taskSync.read" onPress={session.readSync}>{say(word)}</Button></Row>;
}

function Points({ id, names }) {
  const { say } = useSync();
  return (
    <Frame well card role="group" labelledBy={`sync-${id}`}>
      <Heading level={4} id={`sync-${id}`}>{say(`offline.${id}`)}</Heading>
      <List kind="bullets" items={names.map((name) => ({ key: name, content: <Words>{say(`offline.${id}.${name}`)}</Words> }))} />
    </Frame>
  );
}

function Offline() {
  const { view: { silentSince, readAt, isTrying }, time, say } = useSync();
  return (
    <Stack>
      <PageState id="sync-offline" kind="offline" word={say('offline.word')} title={say('offline')} kept={isTrying ? say('offline.trying') : undefined} actions={<Again word="try" />}>{say('offline.since', { time: time(silentSince), copy: time(readAt) })}</PageState>
      <Panels>
        <Panel as="half"><Points id="can" names={['read', 'write']} /></Panel>
        <Panel as="half"><Points id="wait" names={['take', 'choose', 'send']} /></Panel>
      </Panels>
    </Stack>
  );
}

/** The platform was asked for this task and does not show it. Why is not known, so nothing here says that it was deleted. */
function Gone() {
  const { view: { notFoundSince, readAt }, time, say } = useSync();
  return <PageState id="sync-gone" kind="unknown" title={say('gone')} kept={say('gone.kept', { time: time(readAt) })}>{`${say('gone.since', { time: time(notFoundSince) })} ${say('gone.explain')}`}</PageState>;
}

function NotRead() {
  const { view: { last, readAt }, time, why, say } = useSync();
  return <PageState id="sync-not-read" kind="error" title={say('not-read', { time: time(last.at) })} kept={say('copy', { time: time(readAt) })} actions={<Again />}>{why(last)}</PageState>;
}

/** What is known of the copy that is on the page: how old it is, and what the last reading found. That the task is gone is in its record. */
function Copy() {
  const { view: { last, readAt, notFoundSince, silentSince, conflicts, toSend, unknown, onBoard }, time, say } = useSync();
  if (silentSince) return <Offline />;
  // When the last answer was that it is not shown, `Gone` has said all of it.
  if (last?.state === 'not-read' && !(notFoundSince && last.reason === 'not-found-or-no-right')) return <NotRead />;
  if (notFoundSince) return <Again />;
  const isSame = last && last.changed.length === 0;
  const isAlike = conflicts.length + toSend.length + unknown.length === 0;
  return (
    <Stack>
      {last?.isBack && <Message id="sync-back" tone="info">{say('back')}</Message>}
      {isSame ? <Message id="sync-same" tone="success">{say(isAlike ? 'both-same' : 'same', { time: time(last.at) })}</Message> : <Words id="sync-copy">{say('copy', { time: time(readAt) })}</Words>}
      {onBoard && <Words quiet small>{say('board')}</Words>}
      <Again />
    </Stack>
  );
}

function ChangedThere() {
  const { view: { last }, field, say } = useSync();
  if (!last || last.changed.length === 0) return null;
  const cell = (name, side, value, from) => <Value id={`sync-changed-${name}-${side}`} name={name} value={value} from={from} what={`${field(name)}, ${say(`column.${side}`)}`} />;
  const all = last.changed.map((one) => ({ ...one, from: differFrom(one.before, one.now) }));
  const rows = all.map(({ name, before, now, from }) => ({ key: name, cells: [field(name), cell(name, 'before', before, from), cell(name, 'after', now, from)] }));
  return (
    <Section id="sync-changed" level={3} title={say('changed')}>
      <Words>{say('changed.explain')}</Words>
      {all.map(({ name, before, now, from }) => <SameBeginning key={name} id={`sync-changed-${name}`} values={[before, now]} from={from} />)}
      <TaskList label={say('changed')} columns={['field', 'before', 'after'].map((name) => say(`column.${name}`))} rows={rows} />
      <Words quiet small>{say('changed.who')}</Words>
    </Section>
  );
}

function Read() {
  const { view: { notFoundSince } } = useSync();
  return <Stack>{notFoundSince && <Gone />}<Copy /><OpenWrites /><Left /><Conflicts /><Result /><Review /><ToSend /><ChangedThere /></Stack>;
}

export default function TaskSync({ taskId }) {
  const { session, state: { task: open } } = useInterface();
  const { view, time, say } = useSync();
  const { t } = useInterface();
  // `open` is a new object each time that the page has read the task again.
  useEffect(() => { session.loadSync(); }, [session, taskId, open]);
  if (!view) return <PageState id="sync-loading" kind="loading" title={say('loading')} />;
  if (view.state === 'failed') return <PageState id="sync-failed" kind="error" title={say('failed')} actions={<Row><Button id="sync-load" onPress={session.loadSync}>{say('try')}</Button></Row>}>{t(`error.${view.error}`)}</PageState>;
  if (view.state === 'local') return <Words>{say('local')}</Words>;
  if (view.state === 'no-way') return <Words>{say('no-way', { time: time(view.readAt) })}</Words>;
  return view.state === 'read' ? <Read /> : null;
}
