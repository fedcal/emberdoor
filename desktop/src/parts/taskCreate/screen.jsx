import { Button, ExampleNote, Message, OpenProject, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { visible } from '../../core/plain.mjs';
import { shownKey } from '../../core/tasks/create.mjs';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { isOpen, NEW, pendingIn } from './flow.mjs';
import { NewTask, SendTask } from './form.jsx';
import { MadeHere, NotHereYet, Outcome, Unfinished, Why } from './outcome.jsx';
import { Review } from './review.jsx';
import { useSay } from './say.jsx';
import { SplitTask } from './split.jsx';

/** Those of before, over the form. The one that the page is about has its own place. */
function Before({ open }) {
  const { t, session } = useInterface();
  if (!open) return null;
  if (open.state !== 'ok') {
    return <Message id="open-not-read" tone="unmeasured" body={<><Words>{t('taskCreate.open.not-read')}</Words><Row><Button id="open-again" onPress={session.askCreateOpen}>{t('taskCreate.again')}</Button><Button id="let-go-list" starts="taskCreate.letGo" onPress={() => session.letGoCreate(null)}>{t('taskCreate.open.anew')}</Button></Row></>} />;
  }
  return (
    <>
      {open.placed.length > 0 && <Message id="placed" tone="success">{t('taskCreate.placed', { keys: open.placed.map(({ key }) => shownKey(key)).join(', ') })}</Message>}
      {open.writes.length > 0 && <Section id="not-over" title={t('taskCreate.not-over')}><Words>{t('taskCreate.not-over.explain')}</Words>{open.writes.map(({ key, title, id, provider, ...result }) => { const Drawn = result.outcome === 'done' ? NotHereYet : Unfinished; return <Drawn key={result.writeId} item={{ id, key, title, provider, result }} />; })}</Section>}
    </>
  );
}

function Gone() {
  const { t, session } = useInterface();
  return <PageState id="gone" kind="empty" level={2} title={t('taskCreate.gone')} actions={<Button id="to-tasks" primary onPress={() => session.show('tasks')}>{t('tasks.new.to-list')}</Button>}>{t('taskCreate.gone.explain')}</PageState>;
}

/** The task that is sent goes on under its number: a page about its old key has nothing more to do. */
function Page({ view }) {
  const { t } = useInterface();
  const { mode, task, ways, items, here } = view;
  if (here) return <MadeHere made={here} isSplit={mode === 'split'} />;
  if (items) return pendingIn(items).length > 0 ? <Review view={view} /> : <><Note note={view.note} /><Outcome view={view} /></>;
  if (task === 'gone') return <Gone />;
  if ((mode !== 'new' && !task) || (!ways && mode !== 'split')) return <PageState id="create-loading" kind="loading" level={2} title={t('taskCreate.loading')}>{t('taskCreate.loading.explain')}</PageState>;
  const Form = { new: NewTask, send: SendTask, split: SplitTask }[mode];
  return <><Before open={view.open} /><Note note={view.note} /><Form view={view} /></>;
}

/** Why the last try left nothing on the platform. What was typed is under it. */
function Note({ note }) {
  const { t, session } = useSay(note?.provider);
  if (!note) return null;
  const call = note.of === 'send' ? note.result.calls.find(({ outcome }) => outcome === 'refused') : note;
  const isStopped = note.of === 'send' && note.result.outcome === 'cancelled';
  const tone = isStopped ? 'info' : 'danger';
  return (
    <Message id="create-note" focusable tone={tone} body={(
      <>
        <Words strong>{t(isStopped ? 'taskCreate.note.cancelled' : `taskCreate.note.${note.of}`)}</Words>
        {!isStopped && <Why call={call ?? {}} />}
        {note.elsewhere && <Words>{t('taskCreate.note.elsewhere', { folder: visible(note.elsewhere) })}</Words>}
        {note.writeId && <Row><Button id="look-first" starts="taskCreate.look" onPress={() => session.lookForCreate(note.writeId)}>{t('taskCreate.look')}</Button></Row>}
      </>
    )} />
  );
}

export default function TaskCreateScreen() {
  const { state: { project, example, taskCreate } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  return <Page view={taskCreate ?? NEW} />;
}
