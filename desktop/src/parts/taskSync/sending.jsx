/** What waits to be sent, all of what would be written before it is, how it ended, and the writes whose end nobody knows. */
import { visibleLine, visibleText } from '../../core/tasks/suspect-text.mjs';
import { Badge, Button, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { Line, Sign, WriteReview } from '../../ui/task-pieces.jsx';
import { differFrom, SameBeginning, useSync, Value } from './values.jsx';

/** One change that is only here. `why` says what keeps it here, when something does. */
function Waiting({ change: { name, mine, read, seen }, reason }) {
  const { session, field, say } = useSync();
  const id = `sync-waiting-${name}`;
  const from = differFrom(mine, read);
  return (
    <Stack space="close">
      <Line title={field(name)} end={<Row><Badge tone={reason ? 'neutral' : 'warning'}>{say('waiting.mark')}</Badge></Row>} />
      <SameBeginning id={id} values={[mine, read]} from={from} />
      <Value id={id} name={name} value={mine} from={from} what={field(name)} />
      <Words quiet small>{say('conflict.theirs')}</Words>
      <Value id={`${id}-there`} name={name} value={read} from={from} what={`${field(name)}, ${say('conflict.theirs')}`} />
      {reason && <Words>{reason}</Words>}
      <Row><Button id={`${id}-drop`} starts="taskSync.drop" name={say('drop.name', { name: field(name) })} onPress={() => session.dropSync(name, seen)}>{say('drop')}</Button></Row>
    </Stack>
  );
}

export function ToSend() {
  const { session, view: { toSend, unknown, writes }, prepared, say } = useSync();
  if (toSend.length + unknown.length === 0) return null;
  const all = [...toSend.map((change) => ({ change, reason: change.canBeSent ? null : say('waiting.cannot') })), ...unknown.map((change) => ({ change, reason: say('waiting.not-known') }))];
  const canSend = toSend.some(({ canBeSent }) => canBeSent) && writes?.length === 0 && prepared?.state !== 'ready';
  return (
    <Section id="sync-waiting" level={3} title={say('waiting')}>
      <Words>{say('waiting.explain')}</Words>
      <List kind="lines" items={all.map(({ change, reason }) => ({ key: change.name, content: <Waiting change={change} reason={reason} /> }))} />
      {canSend && <Row><Button id="sync-prepare" starts="taskSync.prepare" onPress={() => session.prepareSync()}>{say('prepare')}</Button></Row>}
      {canSend && toSend.length > 1 && <Words quiet small>{say('one-at-a-time')}</Words>}
    </Section>
  );
}

/** A call has '' or null where there is nothing. What is not known never gets into a preview: `prepare` says no instead. */
const shown = (value) => visibleText(value ?? '');
const rowsOf = (calls, say) => calls.flatMap(({ what, before, after, more = [] }, i) => [
  { key: `${i}`, field: say(`call.${what}`), before: shown(before), after: shown(after) },
  ...more.map(({ name, value }) => ({ key: `${i}-${name}`, field: say(`call.${name}`), before: '', after: shown(value) })),
]);

/** Every value to the last character: the dialog that comes after it has less room. */
export function Review() {
  const { session, prepared, why, say } = useSync();
  if (!prepared) return null;
  if (prepared.state !== 'ready') return <Section id="sync-review" level={3} focusable title={say('review')}><Message tone="warning">{`${say('not-ready')} ${why(prepared)}`}</Message></Section>;
  const { account, change: { place }, calls, done } = prepared.preview;
  return (
    <Section id="sync-review" level={3} focusable title={say('review')}>
      <WriteReview id="sync-write" title={say('review.where', { place: visibleLine(place), account: visibleLine(account.name) })} columns={['field', 'before', 'write'].map((name) => say(`column.${name}`))} rows={rowsOf(calls, say)}
        what={done > 0 ? say('review.done', { count: done }) : undefined} unknown={say('unknown')} blank={say('nothing')} note={say('review.note')}
        facts={[[say('review.undo'), say('review.undo.say')], [say('review.stays'), say('review.stays.say')]]} />
      <Row>
        <Button id="sync-send" starts="taskSync.send" onPress={session.sendSync}>{say('send')}</Button>
        <Button id="sync-leave" onPress={session.leaveSync}>{say('leave')}</Button>
      </Row>
    </Section>
  );
}

const TONES = { done: 'success', refused: 'danger', 'not-sent': 'neutral' };
function Outcome({ call: { what, outcome, reason, detail, readBack, candidates } }) {
  const { why, say } = useSync();
  const mark = outcome === 'unknown' ? <Sign sign="not-known">{say('outcome.unknown')}</Sign> : <Badge tone={TONES[outcome]}>{say(`outcome.${outcome}`)}</Badge>;
  return (
    <Stack space="close">
      <Line title={say(`call.${what}`)} under={why({ reason, detail }) || undefined} end={<Row>{mark}</Row>} />
      {typeof readBack === 'string' && outcome !== 'done' && <Words>{say('read-back', { value: visibleText(readBack) || say('nothing') })}</Words>}
      {candidates?.length > 0 && <Words>{say('candidates', { numbers: candidates.map((one) => visibleLine(one)).join(', ') })}</Words>}
    </Stack>
  );
}

const ENDS = { done: 'success', cancelled: 'neutral', refused: 'danger', partly: 'warning', unknown: 'unmeasured' };
export function Result() {
  const { result, historyNotRead, say } = useSync();
  if (!result) return null;
  return (
    <Section id="sync-result" level={3} focusable title={say('result')}>
      <Message tone={ENDS[result.outcome]}>{say(`sent.${result.outcome}`)}</Message>
      {result.isNoted === false && <Message tone="warning">{say('not-noted')}</Message>}
      {result.historyNotRead && <Message tone="unmeasured">{historyNotRead()}</Message>}
      {result.outcome !== 'cancelled' && <List kind="lines" items={result.calls.map((call, i) => ({ key: String(i), content: <Outcome call={call} /> }))} />}
    </Section>
  );
}

function OpenWrite({ write: { writeId, at, calls, isUnknown } }) {
  const { session, time, say } = useSync();
  const name = say('open.what', { what: [...new Set(calls.map(({ what }) => say(`call.${what}`)))].join(', '), time: time(at) });
  const button = (id, starts, word, press) => <Button id={`sync-${id}-${writeId}`} starts={starts} name={say(`${word}.name`, { name })} onPress={() => press(writeId)}>{say(word)}</Button>;
  return (
    <Stack space="close">
      <Line title={name} under={say(isUnknown ? 'open.unknown' : 'open.partly')} />
      <Row>
        {isUnknown ? button('look', 'taskSync.look', 'look', session.lookSync) : button('go-on', 'taskSync.prepare', 'go-on', session.prepareSync)}
        {button('let-go', 'taskSync.letGo', 'let-go', session.letGoSync)}
      </Row>
    </Stack>
  );
}

export function OpenWrites() {
  const { view: { writes }, say } = useSync();
  if (writes === null) return <Message id="sync-open" tone="unmeasured">{say('open.not-read')}</Message>;
  if (writes.length === 0) return null;
  return <Section id="sync-open" level={3} title={say('open')}><List kind="lines" items={writes.map((write) => ({ key: write.writeId, content: <OpenWrite write={write} /> }))} /></Section>;
}
