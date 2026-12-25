/** What became of what was sent: created, created in part, or nobody knows. Nothing here sends: what is left is shown again first. */
import { plain } from '../../core/plain.mjs';
import { shownKey } from '../../core/tasks/create.mjs';
import { visibleLine } from '../../core/tasks/suspect-text.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Facts, Frame, Heading, Link, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';
import { Unseen } from './form.jsx';
import { isDone, isOpen, isOut } from './flow.mjs';
import { useSay } from './say.jsx';

/** The sentences of a reason and of its detail, from the closed lists of the writes. */
export function Why({ call: { state, reason, detail } }) {
  const { t } = useInterface();
  if (!reason) return state === 'no-platform' ? <Words>{t('taskCreate.no-platform')}</Words> : null;
  return <><Words>{t(`task.write.reason.${reason}`)}</Words>{detail && <Words>{t(`task.write.detail.${detail}`)}</Words>}</>;
}

const TONES = { done: 'success', refused: 'danger', 'not-sent': 'neutral', unknown: 'unmeasured' };
const CALLS = { issue: 'issue', create: 'issue', project: 'project', status: 'status' };

function Calls({ calls }) {
  const { t } = useInterface();
  return (
    <List kind="lines" items={calls.map((call) => ({
      key: call.what,
      content: <Line title={t(`taskCreate.call.${CALLS[call.what]}`, { name: visibleLine(call.after ?? '') })} under={call.outcome === 'done' ? undefined : <Why call={call} />} end={<Row><Badge tone={call.saidBy ? 'info' : TONES[call.outcome]} data={{ call: call.outcome }}>{t(call.saidBy ? 'taskCreate.call.said' : `taskCreate.call.${call.outcome}`)}</Badge></Row>} />,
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

/** One write that is not over. `primary` where it is what the page is about. */
export function Unfinished({ item, primary = false }) {
  const { key, title, provider, result } = item;
  const { t, session } = useSay(provider);
  const { writeId, outcome, calls, historyNotRead } = result;
  const isPart = outcome === 'partly';
  return (
    <Frame well role="group" labelledBy={`write-${writeId}`} data={{ write: outcome }}>
      <Heading level={3} id={`write-${writeId}`}>{t(isPart ? 'taskCreate.half' : 'taskCreate.unknown')}</Heading>
      <Words strong>{t('taskCreate.named', { key: plain(key), title: visibleLine(title) })}</Words>
      <Words>{t(isPart ? 'taskCreate.half.explain' : 'taskCreate.unknown.explain', { count: calls.length })}</Words>
      <Calls calls={calls} />
      {item.looked && !isPart && <Message tone="unmeasured">{t('taskCreate.looked.unknown')}</Message>}
      <Candidates provider={provider} writeId={writeId} calls={calls} />
      {historyNotRead && <Message tone="unmeasured">{t('task.write.history-not-read')}</Message>}
      <Words quiet>{t(isPart ? 'taskCreate.half.again' : 'taskCreate.unknown.again')}</Words>
      <Row>
        {isPart && <Button id={`resume-${writeId}`} primary={primary} starts="taskCreate.resume" onPress={() => session.resumeCreate(writeId)}>{t('taskCreate.resume')}</Button>}
        {!isPart && <Button id={`look-${writeId}`} primary={primary} starts="taskCreate.look" onPress={() => session.lookForCreate(writeId)}>{t('taskCreate.look')}</Button>}
        <Button id={`let-go-${writeId}`} starts="taskCreate.letGo" onPress={() => session.letGoCreate(writeId)}>{t(isPart ? 'taskCreate.leave-half' : 'taskCreate.leave-unknown')}</Button>
      </Row>
    </Frame>
  );
}

function Next({ children, primary }) {
  const { t, session } = useInterface();
  return <Section id="task-next" title={t('tasks.next')}>{children}<Row><Button id="to-tasks" primary={primary} onPress={() => session.show('tasks')}>{t('tasks.new.to-list')}</Button></Row></Section>;
}

function Made({ item: { title, key, provider, placed, notKept, result } }) {
  const { t, state: { settings: { language } }, session } = useSay(provider);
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
      <Row><Link id={`open-${number}`} onPress={() => session.openCreated(provider, number)}>{t('taskCreate.open-page', { key: shownKey(number) })}</Link></Row>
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
  const drawn = (item) => { const Drawn = isDone(item) ? Made : isOpen(item) ? Unfinished : isOut(item) ? LetGo : Missing; return <Drawn item={item} primary={item === open[0]} />; };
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
