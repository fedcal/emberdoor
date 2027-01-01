import { countsOf, roomsOf, seen } from '../../core/engine/places.mjs';
import { plain } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { departmentOf } from '../../ui/figures.jsx';
import { Badge, Button, Choice, Disclosure, ExampleNote, Facts, Frame, Link, Message, OpenProject, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { House, Movement, TaskPlace, useIsThere, useSay } from '../../ui/room.jsx';
import { PageState, TaskList } from '../../ui/task-pieces.jsx';

const LEGEND = ['agent', 'working', 'asking', 'delivered', 'resting', 'not-known', 'empty'];
/** `github:owner/repository#70` is called 70. */
const keyOf = (taskId) => plain(taskId.slice(taskId.lastIndexOf('#') + 1));

/** Whose turn it is: who has a hand up, the program that asks for itself, or the task that is open. */
function YourDesk({ desks, asks, tasks, nameIn }) {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  const asking = desks.filter(({ left, state }) => !left && state === 'asking');
  const openTask = (taskId) => { session.openTask(taskId); return session.show('task'); };
  const [first] = [...asking, ...asks];
  return (
    <Section id="your-desk" lead calls={Boolean(first)} title={t('workspace.you')}>
      {!first && <Words>{t('workspace.you.nobody')}</Words>}
      {asking.map(({ id, agent }) => <Words key={id}>{t('workspace.you.asks', { name: nameIn(agent) })}</Words>)}
      {[...new Set(asks.map(({ taskId }) => taskId))].map((taskId) => <Words key={taskId}>{t('workspace.you.program', { key: keyOf(taskId) })}</Words>)}
      <Row>
        {first && isThere('talk') && <Button id="answer" primary onPress={() => session.show('talk')}>{t('workspace.you.answer')}</Button>}
        {isThere('task') && (first ? [first.taskId] : tasks).slice(0, 3).map((taskId) => <Button key={taskId} onPress={() => openTask(taskId)}>{t('workspace.open-task', { key: keyOf(taskId) })}</Button>)}
      </Row>
    </Section>
  );
}

const [MINUTE_MS, LONGEST_COUNT] = [60_000, 60];
/** For how long, in minutes while they are few. It is told anew each minute (computer.mjs). */
function sinceOf(since, t, language) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(since)) / MINUTE_MS));
  if (minutes >= LONGEST_COUNT) return t('workspace.since.time', { time: when(since, language) });
  if (minutes < 2) return t(minutes === 0 ? 'workspace.since.now' : 'workspace.since.minute');
  return t('workspace.since.minutes', { count: minutes });
}

/** A program that works and has nobody at a desk, or one of which nobody knows whether it still does. Never a figure. */
function Programs({ programs }) {
  const { t, state: { settings: { language } } } = useInterface();
  const told = programs.filter(({ state, agents }) => state !== 'running' || agents !== 'some');
  if (told.length === 0) return null;
  const say = ({ taskId, phase, since, state, agents }) => {
    const what = t(`workspace.phase.${phase ?? 'not-known'}`);
    const isRunning = state === 'running';
    const key = ['workspace.program', isRunning ? 'running' : 'doubt', since === null && 'no-time'].filter(Boolean).join('.');
    const said = t(key, { what, ...(since === null ? {} : isRunning ? { since: sinceOf(since, t, language) } : { when: when(since, language) }) });
    const fact = isRunning ? `${said} ${t(`workspace.program.${agents}`)}` : said;
    return told.length > 1 && taskId !== null ? t('workspace.of-task', { key: keyOf(taskId), fact }) : fact;
  };
  return <Section id="workspace-program" title={t('workspace.program')}>{told.map((one, i) => <Words key={i}>{say(one)}</Words>)}</Section>;
}

/** The last fact, once and in words: who stopped the movements, or does not see them, is told the same. */
function Just({ last, nameIn }) {
  const { t, state: { settings: { language } } } = useInterface();
  const variant = last?.unnamed ? `${last.valid ? 'valid' : 'not-valid'}.unnamed` : last && { 'worker-ended': last.status, handoff: last.valid ? 'valid' : 'not-valid', 'seat-freed': last.because, 'run-ended': ['finished', 'stopped'].includes(last.ended) ? last.ended : 'broke-off' }[last.kind];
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

function Ways() {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  return <Row>{['handoffs', 'team', 'trace', 'departments', 'engineCheck'].filter(isThere).map((id) => <Link key={id} id={`to-${id}`} onPress={() => session.show(id)}>{t(`workspace.to.${id}`)}</Link>)}</Row>;
}

const Legend = () => { const { t } = useInterface(); return <Disclosure id="workspace-legend" title={t('workspace.legend')}><Facts pairs={LEGEND.map((id) => [t(`workspace.legend.${id}`), t(`workspace.legend.${id}.says`)])} /></Disclosure>; };

const AWAKE = ['working', 'waiting', 'asking', 'not-known'];
function Workspace({ workspace: { desks: all, last, programs = [], asks = [] }, look }) {
  const { session } = useInterface();
  const isThere = useIsThere();
  const now = seen(all, Date.now());
  const tasks = [...new Set([...now, ...programs, ...asks].map(({ taskId }) => taskId).filter(Boolean))];
  const { say, nameIn } = useSay(tasks.length > 1);
  const only = tasks.length > 1 && (look.only === 'awake' || tasks.includes(look.only)) ? look.only : 'all';
  const shown = now.filter(({ taskId, state, left }) => only === 'all' || (only === 'awake' ? !left && AWAKE.includes(state) : taskId === only));
  const onOpen = isThere('worker') ? ({ id }) => { session.openWorker(id); return session.show('worker'); } : undefined;
  // A list of nobody has no rows: the rooms say that they are empty.
  const Shape = look.view === 'list' && now.length > 0 ? Rows : Rooms;
  return (
    <>
      {tasks.length === 1 && <TaskPlace taskId={tasks[0]} />}
      {now.length > 0 && <><Looks look={{ ...look, only }} tasks={tasks} /><Legend /></>}
      <Programs programs={programs} />
      <YourDesk desks={now} asks={asks} tasks={tasks} nameIn={nameIn} />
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
  if (!workspace) return <PageState id="workspace-reading" kind="loading" shape="cards" level={2} title={t('workspace.reading')} />;
  if (!workspace.desks) return <><PageState id="workspace-failed" kind="error" level={2} title={t('workspace.failed')} actions={again}>{t(`error.${workspace.error}`)}</PageState><Ways /></>;
  const isEmpty = [...seen(workspace.desks, Date.now()), ...workspace.programs ?? [], ...workspace.asks ?? []].length === 0;
  return (
    <>
      {workspace.state === 'failed' && <Message id="workspace-kept" tone="warning" role="alert" body={<><Words>{t('workspace.failed.kept')}</Words><Row>{again}</Row></>} />}
      {isEmpty ? <Empty /> : <Workspace workspace={workspace} look={look} />}
      <Ways />
    </>
  );
}
