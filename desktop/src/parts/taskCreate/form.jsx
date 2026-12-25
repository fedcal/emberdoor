/** The form of a new task (E-05), and the choice of where one of this computer goes. */
import { visibleLine, visibleText } from '../../core/tasks/suspect-text.mjs';
import { Button, Choice, Facts, Field, List, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { ByWhom } from '../../ui/task-pieces.jsx';
import { Choices, NoWays } from './choices.jsx';

/** The field, the text that names it, whether it needs one, and how many lines are in sight. */
const FIELDS = [['title', 'name', true], ['text', 'why', false, 3], ['first', 'first', true], ['second', 'second', false]];

export function Unseen() {
  const { t } = useInterface();
  return <Message id="task-unseen" tone="warning" body={<><Words strong>{t('tasks.unseen')}</Words><Words>{t('tasks.unseen.explain')}</Words></>} />;
}

function Typed({ field: [name, word, required, lines], view: { draft, problems } }) {
  const { t, session } = useInterface();
  const problem = problems[name];
  return (
    <Field name={`new-${name}`} label={t(`tasks.new.${word}`)} hint={required ? t(`tasks.new.${word}.hint`) : undefined} required={required} lines={lines} value={draft[name]}
      problem={problem && t(problem === 'missing' ? `tasks.new.${word}.missing` : `tasks.new.${problem}`)} onChange={(value) => session.typeCreate(name, value)} />
  );
}

export function Who() {
  const { t } = useInterface();
  return <ByWhom id="who" title={t('taskCreate.who')} items={[{ key: 'program', kind: 'agent', word: t('taskCreate.who.word'), say: t('taskCreate.who.say') }]} />;
}

function Where({ view: { ways, choice } }) {
  const { t, session } = useInterface();
  if (ways.state === 'no-platform') return <><NoWays ways={ways} /><Facts pairs={[[t('tasks.new.where'), t('taskCreate.where.here')]]} /></>;
  const options = [{ value: 'there', text: ways.place ? t('taskCreate.where.there', { place: ways.place }) : t('taskCreate.where.there.plain') }, { value: 'here', text: t('taskCreate.where.here') }];
  return <Choice inSight name="create-where" label={t('tasks.new.where')} value={choice.where} options={options} onChange={(where) => session.chooseCreate({ where })} />;
}

/** Looking first, when it goes to GitHub. The button is there also when GitHub could not be read: pressing it asks again, and says why. */
export function LookFirst({ children, starts = 'taskCreate.prepare' }) {
  const { t, session } = useInterface();
  return (
    <Section id="task-next" title={t('tasks.next')} calls>
      <Words>{t('taskCreate.preview.explain')}</Words>
      <Row><Button id="preview" primary starts={starts} onPress={session.previewCreate}>{t('taskCreate.preview')}</Button>{children}</Row>
    </Section>
  );
}

export function LeaveButton({ word = 'tasks.new.back' }) {
  const { t, session } = useInterface();
  return <Button id="leave-form" onPress={() => session.show('tasks')}>{t(word)}</Button>;
}

export function NewTask({ view }) {
  const { t, session } = useInterface();
  const { choice } = view;
  const isHere = choice.where === 'here';
  return (
    <Panels>
      <Panel as="main">
        <Section id="task-needs" lead title={t('tasks.new.what')}>
          <Where view={view} />
          {isHere && <Unseen />}
          {FIELDS.map((field) => <Typed key={field[0]} field={field} view={view} />)}
        </Section>
        {/* The type is asked only for a platform: a task that stays here has none. */}
        {!isHere && <Section id="task-details" title={t('taskCreate.details')}><Choices view={view} /></Section>}
      </Panel>
      <Panel as="side">
        {!isHere && <LookFirst><LeaveButton /></LookFirst>}
        {isHere && <Section id="task-next" title={t('tasks.next')}><Words>{t('tasks.new.create.explain')}</Words><Row><Button id="save-task" primary starts="tasks.create" onPress={session.keepCreateHere}>{t('tasks.new.create')}</Button><LeaveButton /></Row></Section>}
        {isHere ? <Section id="task-place" title={t('tasks.new.place')}><Words>{t('tasks.new.place.explain')}</Words></Section> : <Who />}
      </Panel>
    </Panels>
  );
}

/** One of this computer that goes to GitHub: the same task, and no copy. Its words are changed on its own page. */
export function SendTask({ view }) {
  const { t } = useInterface();
  const { task: { key, fields }, papers } = view;
  const conditions = fields.conditions?.read ?? [];
  return (
    <Panels>
      <Panel as="main">
        <Section id="send-where" lead title={t('taskCreate.send.where')}><Choices view={view} /></Section>
        <Section id="send-what" title={t('taskCreate.send.what')}>
          <Facts pairs={[[t('tasks.new.name'), visibleLine(fields.title.read ?? '')], [t('taskCreate.field.text'), visibleText(fields.text.read || t('taskCreate.nothing'))]]} />
          <Words strong>{t('tasks.new.first')}</Words>
          {conditions.length === 0 ? <Words>{t('taskCreate.nothing')}</Words> : <List kind="numbers" items={conditions.map((one, i) => ({ key: String(i), content: <Words>{visibleText(one)}</Words> }))} />}
        </Section>
      </Panel>
      <Panel as="side">
        <LookFirst><LeaveButton word="taskCreate.send.leave" /></LookFirst>
        <Section id="send-means" title={t('taskCreate.send.means')}>
          <List kind="bullets" items={['number', 'kept', 'until', 'twice'].map((one) => ({ key: one, content: <Words>{t(`taskCreate.send.means.${one}`, { key })}</Words> }))} />
          {papers && <Message id="papers" tone="warning">{t('taskCreate.send.papers', { folder: papers })}</Message>}
        </Section>
        <Who />
      </Panel>
    </Panels>
  );
}
