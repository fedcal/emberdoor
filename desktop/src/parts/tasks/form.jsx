/** The form for a task that is only on this computer (E-05), and what is said once it is there. */
import { plain } from '../../core/plain.mjs';
import { Badge, Button, Facts, Field, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The field, the text that names it, and whether it needs one. */
const FIELDS = [['title', 'name', true], ['text', 'why', false], ['first', 'first', true], ['second', 'second', false]];

const Mark = () => { const { t } = useInterface(); return <Badge tone="info" data={{ mark: 'local' }}>{t('tasks.from.local')}</Badge>; };

/** Read before it is created, and again after: that nobody else sees it. */
function Unseen() {
  const { t } = useInterface();
  return <Message id="task-unseen" tone="warning" body={<><Words strong>{t('tasks.unseen')}</Words><Words>{t('tasks.unseen.explain')}</Words></>} />;
}

function Typed({ field: [name, word, required], newTask: { draft, problems } }) {
  const { t, session } = useInterface();
  const problem = problems[name];
  return (
    <Field name={`new-${name}`} label={t(`tasks.new.${word}`)} hint={required ? t(`tasks.new.${word}.hint`) : undefined} required={required} value={draft[name]}
      problem={problem && t(problem === 'missing' ? `tasks.new.${word}.missing` : 'tasks.new.hidden')} onChange={(value) => session.typeTask(name, value)} />
  );
}

function Made({ made: { key, title } }) {
  const { t, session } = useInterface();
  return (
    <>
      <Section id="task-made" title={t('tasks.new.made', { key })}>
        <Facts pairs={[[t('tasks.new.name'), plain(title)], [t('tasks.who'), t('tasks.who.me')], [t('tasks.new.place'), <Row key="mark"><Mark /></Row>]]} />
      </Section>
      <Unseen />
      <Section id="task-next" title={t('tasks.next')}><Words>{t('tasks.new.to-list.explain')}</Words><Row><Button id="to-tasks" primary onPress={session.leaveNewTask}>{t('tasks.new.to-list')}</Button></Row></Section>
    </>
  );
}

export function NewTask() {
  const { t, session, state: { newTask } } = useInterface();
  if (newTask.made) return <Made made={newTask.made} />;
  return (
    <Panels>
      <Panel as="main">
        <Section id="task-needs" lead title={t('tasks.new.what')}>
          <Facts pairs={[[t('tasks.new.where'), <Row key="mark"><Mark /></Row>]]} />
          <Unseen />
          {FIELDS.map((field) => <Typed key={field[0]} field={field} newTask={newTask} />)}
        </Section>
      </Panel>
      <Panel as="side">
        <Section id="task-next" title={t('tasks.next')}>
          <Words>{t('tasks.new.create.explain')}</Words>
          <Row><Button id="save-task" primary starts="tasks.create" onPress={session.createTask}>{t('tasks.new.create')}</Button><Button id="leave-form" onPress={session.leaveNewTask}>{t('tasks.new.back')}</Button></Row>
        </Section>
        <Section id="task-place" title={t('tasks.new.place')}><Words>{t('tasks.new.place.explain')}</Words></Section>
      </Panel>
    </Panels>
  );
}
