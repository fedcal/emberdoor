import { plainAll } from '../../core/plain.mjs';
import { canBePlaced, hasPage, isPlaced, panelsAt, stripOf } from '../../core/tasks/page.mjs';
import { Badge, Button, CycleLine, ExampleNote, Message, OpenProject, Panel, Panels, Reading, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const TONES = { me: 'warning', 'someone-else': 'info', platform: 'info', engine: 'info', nobody: 'success', 'not-known': 'unmeasured' };

const namesOf = (t, facts) => facts.map((name) => t(`task.fact.${name}`)).join(', ');

/** The one main button of the page, or what is missing for it. It leads to the panel that does the next thing: nothing happens before the person has read it. */
function Next({ read: { task, step }, panels }) {
  const { t, session, parts } = useInterface();
  const { action, waitsFor, missing } = step;
  if (canBePlaced(step, task) && hasPage(parts, 'taskStates')) return <Button id="next" primary onPress={() => session.show('taskStates')}>{t('task.next.choose')}</Button>;
  if (missing.length > 0) return <Message id="missing" tone="unmeasured">{t('task.next.needs', { names: namesOf(t, missing) })}</Message>;
  if (!action) return <Words quiet>{t(waitsFor === 'not-known' ? 'task.next.not-known' : 'task.next.none')}</Words>;
  if (!panels.some(({ id }) => id === action)) return <Words quiet>{t('task.next.missing')}</Words>;
  return <Button id="next" primary onPress={() => session.moveTo(`panel-${action}`)}>{t(`${action}.next`)}</Button>;
}

/** Its seven places. Where nobody knows the step none is drawn: "not yet" would say something that nobody knows. */
function Path({ step }) {
  const { t } = useInterface();
  if (!isPlaced(step)) return <Message id="no-step" tone="unmeasured">{t('task.no-step')}</Message>;
  const strip = stripOf(step).map(({ id, state }) => ({ id, state, name: t(`task.station.${id}`), say: t(`task.place.${state}`) }));
  return <CycleLine steps={strip} label={t('task.strip')} />;
}

/** Where the task is, whose turn it is and why, as it was worked out from what could be read. */
function Where({ read, panels }) {
  const { t, session } = useInterface();
  const { step, unread } = read;
  const [reason, values] = step.why;
  const badge = isPlaced(step) && <Badge tone={TONES[step.waitsFor]} data={{ step: step.step }}>{t(`task.step.${step.step}`)}</Badge>;
  return (
    <Section id="where" lead calls={step.waitsFor === 'me'} title={t(`task.turn.${step.waitsFor}`)} badge={badge}>
      <Path step={step} />
      <Words>{t(reason, plainAll(values))}</Words>
      {step.lapsed && <Message id="lapsed" tone="warning">{t(`task.lapsed.${step.lapsed}`)}</Message>}
      {step.notValid > 0 && <Message id="not-valid" tone="warning">{t('task.not-valid', { count: step.notValid })}</Message>}
      {unread.length > 0 && <Message id="unread" tone="unmeasured">{t('task.unread', { names: namesOf(t, unread) })}</Message>}
      <Next read={read} panels={panels} />
      <Button id="read-task" starts="task.read" onPress={session.readTask}>{t('task.read-again')}</Button>
    </Section>
  );
}

function OpenTask({ read }) {
  const { t, parts, screens } = useInterface();
  const panels = panelsAt(parts, read.step.step);
  return (
    <>
      <Where read={read} panels={panels} />
      {panels.map(({ id }) => { const Drawn = screens[id]; return <Section key={id} focusable id={`panel-${id}`} title={t(`${id}.title`)}><Drawn taskId={read.id} /></Section>; })}
    </>
  );
}

function NotOpen({ task }) {
  const { t, session } = useInterface();
  if (!task) return <Section id="no-task" title={t('task.none')}><Words>{t('task.none.explain')}</Words><Button id="leave-task" onPress={() => session.show('tasks')}>{t('task.leave')}</Button></Section>;
  const gone = task.state === 'gone';
  return (
    <Section id="no-task" title={t(gone ? 'task.gone' : 'task.failed')}>
      <Message tone="warning">{t(gone ? 'task.gone.explain' : `error.${task.error}`)}</Message>
      <Button id="read-task" primary starts="task.read" onPress={session.readTask}>{t('task.read-again')}</Button>
    </Section>
  );
}

export default function TaskScreen() {
  const { state: { project, example, task } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  if (task?.state === 'reading') return <Reading />;
  return task?.state === 'read' ? <OpenTask read={task} /> : <NotOpen task={task} />;
}
