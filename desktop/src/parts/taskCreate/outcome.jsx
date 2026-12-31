/** What became of what was sent: created, created in part, or nobody knows. Nothing here sends: what is left is shown again first. */
import { plain } from '../../core/plain.mjs';
import { shownKey } from '../../core/tasks/create.mjs';
import { visibleLine } from '../../core/tasks/suspect-text.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Facts, Frame, Heading, Link, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';
import { Unseen } from './form.jsx';
import { isDone, isOpen, isOut, isToCheck, needsLook, numberIn } from './flow.mjs';
import { useSay } from './say.jsx';

/** The sentences of a reason and of its detail, from the closed lists of the writes. */
export function Why({ call: { state, reason, detail } }) {
  const { t } = useInterface();
  if (!reason) return state === 'no-platform' ? <Words>{t('taskCreate.no-platform')}</Words> : null;
  return <><Words>{t(`task.write.reason.${reason}`)}</Words>{detail && <Words>{t(`task.write.detail.${detail}`)}</Words>}</>;
}

const TONES = { done: 'success', refused: 'danger', 'not-sent': 'neutral', unknown: 'unmeasured' };
const CALLS = { issue: 'issue', create: 'issue', project: 'project', status: 'status' };

/** `made` with an unknown outcome: it is there, and only how it is there is not known. */
const wordOf = ({ saidBy, outcome, made }) => (saidBy ? 'said' : outcome === 'unknown' && made ? 'made' : outcome);

function Under({ provider, call }) {
  const { t } = useSay(provider);
  const { outcome, after, readBack } = call;
  if (outcome === 'done') return null;
  return <><Why call={call} />{typeof readBack === 'string' && readBack !== after && <Words>{t('taskCreate.call.now', { name: visibleLine(readBack) })}</Words>}</>;
}

function Calls({ provider, calls }) {
  const { t } = useInterface();
  return (
    <List kind="lines" items={calls.map((call) => ({
      key: call.what,
      content: <Line title={t(`taskCreate.call.${CALLS[call.what]}`, { name: visibleLine(call.after ?? '') })} under={call.outcome === 'done' ? undefined : <Under provider={provider} call={call} />} end={<Row><Badge tone={call.saidBy ? 'info' : TONES[call.outcome]} data={{ call: call.outcome }}>{t(`taskCreate.call.${wordOf(call)}`)}</Badge></Row>} />,
    }))} />
  );
}

/** Those that look the same. The app never says that one of them is it: the person looks. */
function Candidates({ provider, writeId, calls }) {
  const { t, session } = useSay(provider);
  const numbers = calls.flatMap(({ candidates = [] }) => candidates);
  if (numbers.length === 0) return null;
  const lineOf = (number) => (
    <Line title={<Row><Link id={`candidate-${number}`} onPress={() => session.openCreated(provider, number)}>{t('taskCreate.open-page', { key: shownKey(number) })}</Link></Row>}
      end={<Row><Button id={`this-${number}`} name={t('taskCreate.this.name', { number: shownKey(number) })} starts="taskCreate.itIsThis" onPress={() => session.itIsThisOne(writeId, number)}>{t('taskCreate.this')}</Button></Row>} />
  );
  return <><Words>{t('taskCreate.candidates')}</Words><List kind="lines" items={numbers.map((number) => ({ key: number, content: lineOf(number) }))} /></>;
}

function OpenPage({ provider, number }) {
  const { t, session } = useSay(provider);
  return <Row><Link id={`open-${number}`} onPress={() => session.openCreated(provider, number)}>{t('taskCreate.open-page', { key: shownKey(number) })}</Link></Row>;
}

/** The texts of a write that is not over: the platform made it and it has to be looked at, a part of it is there, or nobody knows. */
const TEXTS = Object.freeze({
  made: { title: 'taskCreate.made', explain: 'taskCreate.made.explain', again: 'taskCreate.made.again', looked: 'taskCreate.looked.made', look: 'taskCreate.look.again', leave: 'taskCreate.leave-half' },
  look: { title: 'taskCreate.half', explain: 'taskCreate.half.explain', again: 'taskCreate.half.look', looked: 'taskCreate.looked.unknown', look: 'taskCreate.look.again', leave: 'taskCreate.leave-half' },
  half: { title: 'taskCreate.half', explain: 'taskCreate.half.explain', again: 'taskCreate.half.again', leave: 'taskCreate.leave-half' },
  unknown: { title: 'taskCreate.unknown', explain: 'taskCreate.unknown.explain', again: 'taskCreate.unknown.again', looked: 'taskCreate.looked.unknown', look: 'taskCreate.look', leave: 'taskCreate.leave-unknown' },
});
const stateOf = (item) => (isToCheck(item) ? 'made' : item.result.outcome === 'unknown' ? 'unknown' : needsLook(item) ? 'look' : 'half');

/** One write that is not over. `primary` where it is what the page is about. */
export function Unfinished({ item, primary = false }) {
  const { key, title, provider, result } = item;
  const { t, session } = useSay(provider);
  const { writeId, outcome, calls, historyNotRead } = result;
  const number = numberIn(item);
  const state = stateOf(item);
  const texts = TEXTS[state];
  return (
    <Frame well role="group" labelledBy={`write-${writeId}`} data={{ write: outcome }}>
      <Heading level={3} id={`write-${writeId}`}>{t(texts.title, { key: shownKey(number ?? '') })}</Heading>
      <Words strong>{t('taskCreate.named', { key: plain(number ?? key), title: visibleLine(title) })}</Words>
      <Words>{t(texts.explain, { count: calls.length })}</Words>
      <Calls provider={provider} calls={calls} />
      {item.looked && texts.looked && <Message tone="unmeasured">{t(texts.looked)}</Message>}
      <Candidates provider={provider} writeId={writeId} calls={calls} />
      {historyNotRead && <Message tone="unmeasured">{t('task.write.history-not-read')}</Message>}
      {state === 'made' && calls.length > 1 && <Words>{t('taskCreate.made.rest')}</Words>}
      <Words quiet>{t(texts.again)}</Words>
      {number && <OpenPage provider={provider} number={number} />}
      <Row>
        {texts.look
          ? <Button id={`look-${writeId}`} primary={primary} starts="taskCreate.look" onPress={() => session.lookForCreate(writeId)}>{t(texts.look)}</Button>
          : <Button id={`resume-${writeId}`} primary={primary} starts="taskCreate.resume" onPress={() => session.resumeCreate(writeId)}>{t('taskCreate.resume')}</Button>}
        <Button id={`let-go-${writeId}`} starts="taskCreate.letGo" onPress={() => session.letGoCreate(writeId)}>{t(texts.leave)}</Button>
      </Row>
    </Frame>
  );
}

/** All of it is on the platform, and only the files of this computer do not say so yet. The app tries again by itself. */
export function NotHereYet({ item }) {
  const { title, provider, result: { writeId } } = item;
  const { t } = useSay(provider);
  const number = numberIn(item);
  return (
    <Frame well role="group" labelledBy={`write-${writeId}`} data={{ write: 'done' }}>
      <Heading level={3} id={`write-${writeId}`}>{t('taskCreate.made', { key: shownKey(number) })}</Heading>
      <Words strong>{t('taskCreate.named', { key: number, title: visibleLine(title) })}</Words>
      <Message tone="warning">{t('taskCreate.done.not-kept')}</Message>
      <OpenPage provider={provider} number={number} />
    </Frame>
  );
}

function Next({ children, primary }) {
  const { t, session } = useInterface();
  return <Section id="task-next" title={t('tasks.next')}>{children}<Row><Button id="to-tasks" primary={primary} onPress={() => session.show('tasks')}>{t('tasks.new.to-list')}</Button></Row></Section>;
}

function Made({ item: { title, key, provider, placed, notKept, result } }) {
  const { t, state: { settings: { language } } } = useSay(provider);
  const number = placed?.key ?? notKept?.key;
  const [issue, board, status] = result.calls;
  return (
    <>
      {issue.saidBy ? <Message id="said-by-person" tone="info">{t('taskCreate.done.said', { key: shownKey(number) })}</Message> : <Message tone="success">{t('taskCreate.done', { key: shownKey(number), time: when(result.at, language) })}</Message>}
      <Facts pairs={[
        [t('tasks.new.name'), visibleLine(title)], [t('taskCreate.done.before'), t('taskCreate.done.before.say', { key: plain(key) })],
        ...(board ? [[t('taskCreate.field.board'), visibleLine(board.after)]] : []), ...(status ? [[t('taskCreate.field.status'), visibleLine(status.after)]] : []),
        [t('taskCreate.done.history'), t('taskCreate.done.history.say')],
      ]} />
      {notKept && <Message id="not-kept" tone="warning">{t('taskCreate.done.not-kept')}</Message>}
      <OpenPage provider={provider} number={number} />
    </>
  );
}

/** An earlier write had made it. This time nothing was sent. */
function MadeBefore({ item: { title, provider, already, notKept } }) {
  const { t } = useSay(provider);
  return (
    <>
      <Message tone="info">{t('taskCreate.already', { key: shownKey(already) })}</Message>
      <Words strong>{t('taskCreate.named', { key: already, title: visibleLine(title) })}</Words>
      {notKept && <Message tone="warning">{t('taskCreate.done.not-kept')}</Message>}
      <OpenPage provider={provider} number={already} />
    </>
  );
}

/** Still only here: nothing of it is on the platform, or a look has found that it is not there. */
function Missing({ item: { title, key, provider, result } }) {
  const { t } = useSay(provider);
  const call = result?.calls.find(({ outcome }) => outcome === 'refused' || outcome === 'not-sent');
  return <><Line title={t('taskCreate.named', { key: plain(key), title: visibleLine(title) })} under={t('taskCreate.missing')} end={<Row><Badge tone="danger" data={{ call: 'missing' }}>{t('taskCreate.call.missing')}</Badge></Row>} />{call && <Why call={call} />}</>;
}

/** A person let go of it: the app no longer says anything about it. */
function LetGo({ item: { title, key } }) {
  const { t } = useInterface();
  return <Line title={t('taskCreate.named', { key: plain(key), title: visibleLine(title) })} under={t('taskCreate.let-go.let-go')} />;
}

export function Outcome({ view: { items, task, mode } }) {
  const { t, session } = useInterface();
  const open = items.filter(isOpen);
  const missing = items.filter((item) => !isOut(item));
  const isOver = items.every(isDone);
  const drawn = (item) => { const Drawn = item.already ? MadeBefore : isDone(item) ? Made : isOpen(item) ? Unfinished : isOut(item) ? LetGo : Missing; return <Drawn item={item} primary={item === open[0]} />; };
  return (
    <>
      <Section id="outcome" lead title={t(isOver ? 'taskCreate.created' : 'taskCreate.outcome')}>
        <List kind="lines" items={items.map((item) => ({ key: item.id, content: drawn(item) }))} />
        {mode === 'split' && <Words>{t('taskCreate.whole.stays', { key: plain(task.key) })}</Words>}
      </Section>
      {open.length === 0 && missing.length > 0 && (
        <Section id="missing-next" title={t('taskCreate.missing.title')}><Words>{t('taskCreate.missing.explain')}</Words><Row><Button id="preview-missing" primary starts="taskCreate.prepare" onPress={session.previewMissing}>{t('taskCreate.missing.create')}</Button></Row></Section>
      )}
      <Next primary={isOver}>{missing.length > 0 && open.length > 0 && <Words>{t('taskCreate.missing.first')}</Words>}</Next>
    </>
  );
}

export function MadeHere({ made, isSplit }) {
  const { t } = useInterface();
  return (
    <>
      <Section id="task-made" lead title={t(isSplit ? 'taskCreate.parts.made' : 'tasks.new.made', { key: made[0].key })}>
        <List kind="lines" items={made.map(({ id, key, title }) => ({ key: id, content: <Words>{t('taskCreate.named', { key: plain(key), title: visibleLine(title) })}</Words> }))} />
      </Section>
      <Unseen />
      <Next primary><Words>{t('tasks.new.to-list.explain')}</Words></Next>
    </>
  );
}
