import { plain } from '../../core/plain.mjs';
import { Button, List, Loading, Message, Panel, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** All of them, by name: the question can have only the first ones, and says that the others are here. */
function Named({ id, title, rows }) {
  const { t } = useInterface();
  if (rows.length === 0) return null;
  const name = ({ key, title: said }) => (said === null ? t('taskCopy.untitled', { key: plain(key) }) : t('taskCopy.one', { key: plain(key), title: plain(said) }));
  return <><Words id={id} strong>{t(title, { count: rows.length })}</Words><List kind="bullets" items={rows.map((row) => ({ key: row.id, content: <Words>{name(row)}</Words> }))} /></>;
}

function Copy({ tasks: { rows, broken, whole } }) {
  const { t, session } = useInterface();
  if (rows.length === 0 && broken.length === 0 && whole) return <Words quiet>{t('taskCopy.none')}</Words>;
  return (
    <>
      <Words>{t('taskCopy.count', { count: rows.length + broken.length })}</Words>
      <Named id="copy-local" title="taskCopy.local" rows={rows.filter(({ provider }) => provider === 'local')} />
      <Named id="copy-unsent" title="taskCopy.unsent" rows={rows.filter(({ provider, toSend }) => provider !== 'local' && toSend)} />
      {broken.length > 0 && <Message id="copy-broken" tone="unmeasured">{t('taskCopy.broken', { keys: broken.map(({ key }) => plain(key)).join(', ') })}</Message>}
      <Row><Button id="forget-copy" danger starts="taskCopy.forget" onPress={session.forgetTaskCopy}>{t('taskCopy.forget')}</Button></Row>
      <Words quiet small>{t('taskCopy.forget.explain')}</Words>
    </>
  );
}

function NotRead({ tasks }) {
  const { t, session } = useInterface();
  if (tasks?.state !== 'failed') return <Loading title={t('taskCopy.reading')} />;
  return <><Message id="copy-not-read" tone="warning">{t('taskCopy.not-read')}</Message><Row><Button id="read-copy" starts="tasks.read" onPress={session.readTasks}>{t('taskCopy.again')}</Button></Row></>;
}

/** It says what is in the list of the tasks (`state.tasks`). The question reads the files again by itself. */
export default function TaskCopy() {
  const { t, state: { project, example, tasks } } = useInterface();
  const isOpen = project && !example;
  return (
    <Panel as="half">
      <Section id="task-copy" focusable title={t('taskCopy.title')} fill>
        <Words>{t('taskCopy.explain')}</Words>
        {!isOpen && <Words quiet>{t('taskCopy.no-project')}</Words>}
        {isOpen && (tasks?.rows && tasks.state !== 'failed' ? <Copy tasks={tasks} /> : <NotRead tasks={tasks} />)}
      </Section>
    </Panel>
  );
}
