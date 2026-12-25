import { countsOf, nameOf, roomsOf, seen } from '../../core/engine/places.mjs';
import { plain } from '../../core/plain.mjs';
import { stripOf } from '../../core/tasks/page.mjs';
import { when } from '../../core/when.mjs';
import { departmentOf } from '../../ui/figures.jsx';
import { Badge, Button, Choice, CycleLine, Disclosure, ExampleNote, Facts, Frame, Link, Message, OpenProject, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { House } from '../../ui/room.jsx';
import { PageState, TaskList } from '../../ui/task-pieces.jsx';

const TONES = { seated: 'neutral', working: 'info', waiting: 'info', asking: 'warning', delivered: 'success', ended: 'neutral', stopped: 'danger', 'not-known': 'unmeasured' };
const LEGEND = ['agent', 'working', 'asking', 'delivered', 'resting', 'not-known', 'empty'];
/** A page that is there: a way that leads nowhere is not shown. */
const useIsThere = () => { const { parts } = useInterface(); return (id) => parts.some((part) => part.id === id && part.screen); };
/** `github:owner/repository#70` is called 70. */
const keyOf = (taskId) => plain(taskId.slice(taskId.lastIndexOf('#') + 1));

/** The word of a state is not enough for two figures that look the same: which of the facts it is stands under it. */
function factOf({ state, status, at, document: paper }, t, time) {
  if (state === 'delivered') return paper;
  if (state === 'stopped') return t(paper ? 'workspace.fact.stopped-with' : 'workspace.fact.stopped', { document: paper, time });
  if (state === 'not-known') return at && status === null ? t('workspace.fact.silent', { time }) : t('workspace.fact.end-not-known');
  return t(`workspace.fact.${state}`, { time });
}

/** What is said of a desk, the same words in the house and in the list. `several` tasks are told apart by their key. */
function useSay(several) {
  const { t, state: { settings: { language } } } = useInterface();
  const nameIn = (agent) => (agent === null ? t('workspace.helper') : plain(nameOf(agent)));
  const say = (desk) => {
    const state = t(desk.left ? 'workspace.state.left' : desk.state === 'stopped' ? `workspace.state.${desk.status}` : `workspace.state.${desk.state}`);
    const fact = desk.left ? t('workspace.fact.left') : factOf({ ...desk, document: desk.document && plain(desk.document) }, t, desk.at && when(desk.at, language, 'hour'));
    return { name: nameIn(desk.agent), ...(desk.agent === null ? {} : { language: 'en' }), state, tone: desk.left ? 'neutral' : TONES[desk.state], more: several ? t('workspace.of-task', { key: keyOf(desk.taskId), fact }) : fact };
  };
  return { say, nameIn };
}

/** The choice "Movement" of the settings, where one needs it. When the computer asks for less motion there is nothing to stop. */
function Movement() {
  const { t, session, moves, platform } = useInterface();
  if (platform.useLess().motion) return <Words quiet small>{t('workspace.motion.system')}</Words>;
  return <Button id="workspace-motion" onPress={() => session.changeSetting('motion', moves ? 'none' : 'system')}>{t(moves ? 'workspace.motion.stop' : 'workspace.motion.start')}</Button>;
}

/** Whose turn it is: who has a hand up, or the task that is open. */
function YourDesk({ desks, nameIn }) {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  const asking = desks.filter(({ left, state }) => !left && state === 'asking');
  const openTask = (taskId) => { session.openTask(taskId); return session.show('task'); };
  const [first] = asking;
  return (
    <Section id="your-desk" lead calls={Boolean(first)} title={t('workspace.you')}>
      {!first && <Words>{t('workspace.you.nobody')}</Words>}
      {asking.map(({ id, agent }) => <Words key={id}>{t('workspace.you.asks', { name: nameIn(agent) })}</Words>)}
      <Row>
        {first && isThere('talk') && <Button id="answer" primary onPress={() => session.show('talk')}>{t('workspace.you.answer')}</Button>}
        {isThere('task') && [...new Set((first ? [first] : desks).map(({ taskId }) => taskId))].slice(0, 3).map((taskId) => <Button key={taskId} onPress={() => openTask(taskId)}>{t('workspace.open-task', { key: keyOf(taskId) })}</Button>)}
      </Row>
    </Section>
  );
}

/** The last fact, once and in words: who stopped the movements, or does not see them, is told the same. */
function Just({ last, nameIn }) {
  const { t, state: { settings: { language } } } = useInterface();
  const variant = last && { 'worker-ended': last.status, handoff: last.valid ? 'valid' : 'not-valid', 'seat-freed': last.because, 'run-ended': ['finished', 'stopped'].includes(last.ended) ? last.ended : 'broke-off' }[last.kind];
  const key = last && ['workspace.just', last.kind, variant].filter(Boolean).join('.');
  return (
    <Frame space="tight">
      <Words quiet small>{last ? t('workspace.just.at', { time: when(last.at, language, 'hour') }) : t('workspace.just')}</Words>
      <Words id="just-happened" role="status">{last ? t(key, { name: nameIn(last.agent), document: plain(last.document ?? '') }) : t('workspace.just.nothing')}</Words>
    </Frame>
  );
}

function Rows({ desks, say, onOpen }) {
  const { t } = useInterface();
  const cells = (desk) => {
    const { name, language, state, tone, more } = say(desk);
    const who = <Stack space="tight"><Words strong meaning={{ language }}>{name}</Words><Words quiet small>{t('workspace.agent')}</Words></Stack>;
    const open = onOpen ? [<Link key="open" name={t('workspace.open.name', { name })} onPress={() => onOpen(desk)}>{t('workspace.open')}</Link>] : [];
    return [who, t(`workspace.room.${departmentOf(desk.agent) ?? 'others'}`), <Badge key="state" tone={tone} data={{ desk: desk.id, state: desk.state }}>{state}</Badge>, more, ...open];
  };
  const columns = ['who', 'room', 'state', 'fact', ...(onOpen ? ['open'] : [])].map((name) => t(`workspace.column.${name}`));
  return <TaskList label={t('workspace.list')} columns={columns} rows={desks.map((desk) => ({ key: desk.id, cells: cells(desk) }))} />;
}

function Rooms({ desks, say, onOpen }) {
  const { t } = useInterface();
  function tallyOf(some) {
    const counts = countsOf(some);
    const [kind] = ['asking', 'working', 'unknown'].filter((name) => counts[name] > 0);
    return some.length > 1 && kind ? t(`workspace.tally.${kind}`, { count: counts[kind] }) : null;
  }
  return <House rooms={roomsOf(desks, departmentOf)} say={say} word={t('workspace.agent')} titleOf={(id) => t(`workspace.room.${id}`)} tallyOf={tallyOf} empty={t('workspace.room.empty')} onOpen={onOpen} />;
}

function Looks({ look, tasks }) {
  const { t, session } = useInterface();
  const options = (names) => names.map((value) => ({ value, text: t(`workspace.${value}`) }));
  return (
    <Row>
      <Choice inSight name="workspace-view" label={t('workspace.view-as')} value={look.view} options={options(['house', 'list'])} onChange={(view) => session.lookAtWorkspace({ view })} />
      {tasks.length > 1 && <Choice inSight={tasks.length < 6} name="workspace-only" label={t('workspace.only')} value={look.only} options={[...options(['all', 'awake']), ...tasks.map((id) => ({ value: id, text: keyOf(id) }))]} onChange={(only) => session.lookAtWorkspace({ only })} />}
      {look.view === 'house' && <Movement />}
    </Row>
  );
}

/** Where the open task is, when the desks are of that one alone. */
function Strip({ tasks }) {
  const { t, state: { task } } = useInterface();
  if (task?.state !== 'read' || tasks.length !== 1 || task.id !== tasks[0]) return null;
  return <CycleLine steps={stripOf(task.step).map(({ id, state }) => ({ id, state, name: t(`task.station.${id}`), say: t(`task.place.${state}`) }))} label={t('task.strip')} />;
}

function Ways() {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  return <Row>{['handoffs', 'team', 'trace', 'departments', 'engineCheck'].filter(isThere).map((id) => <Link key={id} id={`to-${id}`} onPress={() => session.show(id)}>{t(`workspace.to.${id}`)}</Link>)}</Row>;
}

const Legend = () => { const { t } = useInterface(); return <Disclosure id="workspace-legend" title={t('workspace.legend')}><Facts pairs={LEGEND.map((id) => [t(`workspace.legend.${id}`), t(`workspace.legend.${id}.says`)])} /></Disclosure>; };

const AWAKE = ['working', 'waiting', 'asking', 'not-known'];
function Workspace({ workspace: { desks: all, last }, look }) {
  const { session } = useInterface();
  const isThere = useIsThere();
  const now = seen(all, Date.now());
  const tasks = [...new Set(now.map(({ taskId }) => taskId))];
  const { say, nameIn } = useSay(tasks.length > 1);
  const only = tasks.length > 1 && (look.only === 'awake' || tasks.includes(look.only)) ? look.only : 'all';
  const shown = now.filter(({ taskId, state, left }) => only === 'all' || (only === 'awake' ? !left && AWAKE.includes(state) : taskId === only));
  const onOpen = isThere('worker') ? ({ id }) => session.openWorker(id) : undefined;
  const Shape = look.view === 'list' ? Rows : Rooms;
  return (
    <>
      <Strip tasks={tasks} />
      <Looks look={{ ...look, only }} tasks={tasks} />
      <Legend />
      <YourDesk desks={now} nameIn={nameIn} />
      <Shape desks={shown} say={say} onOpen={onOpen} />
      <Just last={last} nameIn={nameIn} />
    </>
  );
}

/** Nobody has a desk: the rooms are there, and what to do to fill them. */
function Empty() {
  const { t, session } = useInterface();
  return (
    <>
      <PageState id="workspace-empty" kind="empty" level={2} title={t('workspace.empty')} actions={<Button id="choose-task" primary onPress={() => session.show('tasks')}>{t('workspace.empty.choose')}</Button>}>{t('workspace.empty.explain')}</PageState>
      <Rooms desks={[]} say={() => null} />
    </>
  );
}

export default function WorkspaceScreen() {
  const { t, session, state: { project, example, workspace, workspaceLook: look } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  const again = <Button id="read-workspace" primary={!workspace?.desks} onPress={session.readWorkspace}>{t('workspace.again')}</Button>;
  if (!workspace) return <PageState id="workspace-reading" kind="loading" level={2} title={t('workspace.reading')} />;
  if (!workspace.desks) return <><PageState id="workspace-failed" kind="error" level={2} title={t('workspace.failed')} actions={again}>{t(`error.${workspace.error}`)}</PageState><Ways /></>;
  const isEmpty = seen(workspace.desks, Date.now()).length === 0;
  return (
    <>
      {workspace.state === 'failed' && <Message id="workspace-kept" tone="warning" role="alert" body={<><Words>{t('workspace.failed.kept')}</Words><Row>{again}</Row></>} />}
      {isEmpty ? <Empty /> : <Workspace workspace={workspace} look={look} />}
      <Ways />
    </>
  );
}
