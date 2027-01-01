import { firstOf } from '../../core/first-of.mjs';
import { plain } from '../../core/plain.mjs';
import { UNPLACED } from '../../core/tasks/order.mjs';
import { hasPage } from '../../core/tasks/page.mjs';
import { when } from '../../core/when.mjs';
import { Button, ExampleNote, Frame, List, Message, OpenProject, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState } from '../../ui/task-pieces.jsx';
import { AllTasks } from './all.jsx';
import { Former } from './former.jsx';
import { NewTask } from './form.jsx';
import { isCreating } from './new-task.mjs';
import { topId, topOf } from './places.mjs';
import { HereMark, isHere, useOpenTask, useTaskWords } from './row.jsx';

const MOST_KEYS = 10;
const [STRANGER] = UNPLACED;

function Ways({ primary }) {
  const { t, session, parts } = useInterface();
  const canImport = hasPage(parts, 'taskImport');
  /** The page that can send it to GitHub too, once it is there. Until then the form of this one, for a task that stays here. */
  const create = () => { if (!hasPage(parts, 'taskCreate')) return session.startTask(); session.beginTask(); return session.show('taskCreate'); };
  return (
    <>
      {canImport && <Button id="import-tasks" primary={primary} name={t('tasks.import.name')} onPress={() => session.show('taskImport')}>{t('tasks.import')}</Button>}
      <Button id="create-task" primary={primary && !canImport} onPress={create}>{t('tasks.create')}</Button>
    </>
  );
}

/** `at` is where it stands among those of `where`, a part of the page above the list. */
function OpenButton({ row, where, at, primary }) {
  const { t } = useInterface();
  const open = useOpenTask(where);
  const { titleOf } = useTaskWords();
  const key = plain(row.key);
  return <Button id={topId(where, at)} primary={primary} name={t('tasks.open.name', { key, title: titleOf(row) })} onPress={() => open(row)}>{t('tasks.open', { key })}</Button>;
}

/** Where it is and why, and for one that is only here its mark. */
function Under({ row }) {
  const { sayOf } = useTaskWords();
  return <><Words quiet>{sayOf(row)}</Words>{isHere(row) && <Row><HereMark /></Row>}</>;
}

/** `from` is how many of them stand before these. */
function Waiting({ rows, where, from = 0 }) {
  const { nameOf } = useTaskWords();
  return <List kind="lines" items={rows.map((row, i) => ({ key: row.id, content: <Line title={nameOf(row)} under={<Under row={row} />} end={<OpenButton row={row} where={where} at={from + i} />} /> }))} />;
}

/** What waits for this person, as far as anybody knows: what is not known is counted, and never taken for nothing. */
function Yours({ rows }) {
  const { t } = useInterface();
  const { nameOf } = useTaskWords();
  const { first: [first, ...next], more } = topOf('yours', rows);
  const unknown = rows.filter(({ waitsFor }) => waitsFor === 'not-known').length;
  return (
    <Section id="tasks-yours" lead calls={Boolean(first)} title={t('tasks.yours')}>
      {first && <Frame well><Line title={<><Words quiet small>{t('tasks.next')}</Words><Words strong>{nameOf(first)}</Words></>} under={<Under row={first} />} end={<OpenButton row={first} where="yours" at={0} primary />} /></Frame>}
      {!first && <Words>{t('tasks.yours.none')}</Words>}
      {next.length > 0 && <Waiting rows={next} where="yours" from={1} />}
      {more > 0 && <Words quiet>{t('tasks.yours.more', { count: more })}</Words>}
      {unknown > 0 && <Message id="turn-not-known" tone="unmeasured">{t('tasks.yours.not-known', { count: unknown })}</Message>}
    </Section>
  );
}

function OthersHave({ rows }) {
  const { t } = useInterface();
  const { first, more } = topOf('others', rows);
  if (first.length === 0) return null;
  return <Section id="tasks-others-have" title={t('tasks.others-have')}><Waiting rows={first} where="others" />{more > 0 && <Words quiet>{t('tasks.others-have.more', { count: more })}</Words>}</Section>;
}

/** What the list cannot show, or shows without knowing where it belongs. */
function Notes({ tasks: { rows, broken, whole } }) {
  const { t, session, parts } = useInterface();
  const strangers = rows.filter(({ place }) => place === STRANGER).length;
  const keysOf = (some) => {
    const { first, more } = firstOf(some, MOST_KEYS);
    const keys = first.map(({ key }) => plain(key)).join(', ');
    return more > 0 ? t('tasks.broken.more', { keys, count: more }) : keys;
  };
  const damaged = broken.filter(({ newer }) => !newer);
  const newer = broken.filter((one) => one.newer);
  return (
    <>
      {!whole && <Message id="tasks-not-whole" tone="warning">{t('tasks.not-whole')}</Message>}
      {damaged.length > 0 && <Message id="tasks-broken" tone="unmeasured">{t('tasks.broken', { keys: keysOf(damaged) })}</Message>}
      {newer.length > 0 && <Message id="tasks-newer" tone="unmeasured">{t('tasks.broken.newer', { keys: keysOf(newer) })}</Message>}
      {strangers > 0 && (
        <Message id="tasks-strangers" tone="unmeasured"
          body={<><Words>{t('tasks.strangers', { count: strangers })}</Words>{hasPage(parts, 'taskStates') && <Row><Button id="choose-states" onPress={() => session.show('taskStates')}>{t('tasks.strangers.choose')}</Button></Row>}</>} />
      )}
    </>
  );
}

/** No list of before to keep in sight. */
function NoList({ tasks }) {
  const { t, session } = useInterface();
  if (tasks?.state !== 'failed') return <PageState id="tasks-reading" kind="loading" shape="lines" level={2} title={t('tasks.reading')}>{t('tasks.reading.explain')}</PageState>;
  return <PageState id="tasks-failed" kind="error" level={2} title={t('tasks.failed')} actions={<Button id="read-tasks" primary onPress={session.readTasks}>{t('tasks.again')}</Button>}>{t(`error.${tasks.error}`)}</PageState>;
}

function NoTasks() {
  const { t, parts, state: { former } } = useInterface();
  return <PageState id="tasks-empty" kind="empty" level={2} title={t('tasks.empty')} actions={<Ways primary={!former} />}>{t(hasPage(parts, 'taskImport') ? 'tasks.empty.explain' : 'tasks.empty.create')}</PageState>;
}

function TaskPage({ tasks }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const { rows, broken, whole, state, at } = tasks;
  if (rows.length === 0 && broken.length === 0 && whole) return <NoTasks />;
  return (
    <>
      {state === 'failed' && <Message id="tasks-kept" tone="warning" role="alert" body={<><Words>{t('tasks.failed.kept', { time: when(at, language) })}</Words><Row><Button id="read-tasks" onPress={session.readTasks}>{t('tasks.again')}</Button></Row></>} />}
      <Notes tasks={tasks} />
      <Yours rows={rows} />
      <OthersHave rows={rows} />
      <AllTasks rows={rows} />
      <Section id="tasks-add" title={t('tasks.add')}><Row><Ways /></Row><Words quiet small>{t('tasks.add.explain')}</Words></Section>
    </>
  );
}

/** The way to what happens by itself, with or without tasks in the list. */
function Rules() {
  const { t, session, parts } = useInterface();
  if (!hasPage(parts, 'taskRules')) return null;
  return <Row><Button id="open-rules" onPress={() => session.show('taskRules')}>{t('tasks.rules')}</Button></Row>;
}

export default function TasksScreen() {
  const { state } = useInterface();
  const { project, example, tasks } = state;
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  if (isCreating(state)) return <NewTask />;
  const isEmpty = tasks?.rows?.length === 0;
  return <><Former primary={isEmpty} />{tasks?.rows ? <TaskPage tasks={tasks} /> : <NoList tasks={tasks} />}<Rules /></>;
}
