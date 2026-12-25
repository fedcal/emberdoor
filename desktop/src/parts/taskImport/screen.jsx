import { when } from '../../core/when.mjs';
import { Badge, Button, Choice, Code, ExampleNote, Facts, Frame, Heading, Message, OpenProject, Panel, Panels, Row, Section, Table, Tiles, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { ByWhom, PageState } from '../../ui/task-pieces.jsx';

/** A field, and where its original is. */
const FIELDS = [['text', 'there'], ['state', 'there'], ['assignee', 'there'], ['labels', 'there'], ['comments', 'there'], ['files', 'there'], ['documents', 'repository'], ['results', 'repository']];
const ALWAYS = ['new', 'present'];
const WHEN_THERE = ['damaged', 'drafts', 'leftOut', 'outside', 'unseen', 'duplicates'];

/** A button to the page of the tasks, once there is one. */
function ToTasks() {
  const { t, session, parts } = useInterface();
  if (!parts.some(({ id, place }) => id === 'tasks' && place)) return null;
  return <Button id="all-tasks" onPress={() => session.show('tasks')}>{t('taskImport.all')}</Button>;
}

/** The program that reads, and that no AI is used. */
function Who() {
  const { t } = useInterface();
  return <ByWhom id="who" title={t('taskImport.who')} items={[{ key: 'program', kind: 'agent', word: t('taskImport.who.word'), say: t('taskImport.who.say') }]} />;
}

function Originals() {
  const { t } = useInterface();
  const rows = FIELDS.map(([field, place]) => ({ key: field, cells: [t(`taskImport.field.${field}`), t(`taskImport.originals.${place}`), t(`taskImport.field.${field}.app`)] }));
  return (
    <Section id="originals" title={t('taskImport.originals')}>
      <Table labelledBy="originals" columns={['what', 'where', 'app'].map((one) => t(`taskImport.originals.${one}`))} rows={rows} />
    </Section>
  );
}

/** Why the boards are not on the list: the missing permission has its command, anything else its reason. */
function NoBoards({ reason }) {
  const { t, session } = useInterface();
  const again = <Button id="ways-again" starts="taskImport.ways" onPress={session.askImportWays}>{t(reason === 'no-right' ? 'taskImport.scope.done' : 'taskImport.retry')}</Button>;
  if (reason !== 'no-right') return <Frame well><Message tone="warning">{t('taskImport.boards-not-read', { why: t(`taskImport.reason.${reason}`) })}</Message><Row>{again}</Row></Frame>;
  return (
    <Frame well data={{ scope: 'missing' }}>
      <Message tone="warning">{t('taskImport.scope')}</Message>
      <Words>{t('taskImport.scope.how')}</Words>
      <Code framed>gh auth refresh --scopes project</Code>
      <Row>{again}</Row>
    </Frame>
  );
}

/** The two choices, each with its number where GitHub gave one. A board has none. */
function HowMany({ many, choice }) {
  const { t, session } = useInterface();
  const count = (value) => (choice.place.includes('/projects/') ? null : many?.[value] ?? null);
  const textOf = (value) => (count(value) === null ? t(`taskImport.many.${value}`) : t('taskImport.many.about', { text: t(`taskImport.many.${value}`), count: count(value) }));
  return (
    <Section id="many" title={t('taskImport.many')}>
      <Choice inSight name="import-much" label={t('taskImport.many.label')} value={choice.much} options={['recent', 'all'].map((value) => ({ value, text: textOf(value) }))} onChange={(much) => session.chooseImport({ much })} />
      {count(choice.much) === null && <Message tone="unmeasured">{t('taskImport.many.unknown')}</Message>}
    </Section>
  );
}

function Choices({ ways, choice }) {
  const { t, session, state } = useInterface();
  const chosen = ways.places.find(({ id }) => id === choice.place);
  const name = ({ kind, name: own }) => t(`taskImport.from.${kind}`, { name: own });
  return (
    <>
      <Section id="from" title={t('taskImport.from')}>
        <Choice name="import-place" label={t('taskImport.from.label')} value={choice.place} options={ways.places.map((one) => ({ value: one.id, text: name(one) }))} onChange={(place) => session.chooseImport({ place })} />
        {chosen && <Facts pairs={[
          [t('taskImport.what'), t(`taskImport.what.${chosen.kind}`, { name: ways.repository })],
          [t('taskImport.holds'), t(`taskImport.holds.${chosen.kind}`)],
          [t('taskImport.connection'), <Badge key="answers" tone="success">{t('taskImport.answers', { time: when(ways.at, state.settings.language) })}</Badge>],
        ]} />}
        {ways.reason && <NoBoards reason={ways.reason} />}
      </Section>
      <HowMany many={ways.many} choice={choice} />
      <Originals />
    </>
  );
}

/** Screen E-02: from where, how many, and who rules each field. */
function Choose({ view }) {
  const { t, session } = useInterface();
  return (
    <Panels>
      <Panel as="main"><Choices ways={view.ways} choice={view.choice} /></Panel>
      <Panel as="side">
        <Section id="go" title={t('taskImport.title')} calls>
          <Button id="import" primary starts="taskImport.start" onPress={session.startImport}>{t('taskImport.import')}</Button>
          <Message tone="info">{t('taskImport.only-reads')}</Message>
        </Section>
        <Section id="kept" title={t('taskImport.kept')}><Words>{t('taskImport.kept.say')}</Words></Section>
        <Who />
      </Panel>
    </Panels>
  );
}

/** Why there is nothing to choose from. */
function NoWays({ ways }) {
  const { t, session, parts } = useInterface();
  if (ways.state === 'no-platform') {
    const create = async () => { await session.show('tasks'); session.startTask(); };
    const actions = (
      <>
        <Button id="connect" primary onPress={() => session.show('connect')}>{t('taskImport.none.connect')}</Button>
        {parts.some(({ id, place }) => id === 'tasks' && place) && <Button id="create-task" onPress={create}>{t('taskImport.none.create')}</Button>}
      </>
    );
    return <PageState id="no-platform" kind="empty" level={2} title={t('taskImport.none')} actions={actions}>{t('taskImport.none.explain')}</PageState>;
  }
  if (ways.state === 'no-store') {
    return <PageState id="no-store" kind="unknown" level={2} title={t('taskImport.no-store')} actions={<Button id="leave-import" onPress={() => session.show('project')}>{t('taskImport.leave')}</Button>}>{t('taskImport.no-store.explain')}</PageState>;
  }
  return (
    <PageState id="not-read" kind="error" level={2} title={t('taskImport.failed')} kept={t('taskImport.failed.kept')}
      actions={<Button id="ways-again" primary starts="taskImport.ways" onPress={session.askImportWays}>{t('taskImport.retry')}</Button>}>
      {t(ways.reason ? `taskImport.reason.${ways.reason}` : `error.${ways.error}`)}
    </PageState>
  );
}

function Reading({ read }) {
  const { t, session } = useInterface();
  return (
    <PageState id="reading" kind="loading" level={2} title={t('taskImport.reading')} kept={t('taskImport.reading.say')}
      actions={<><Button id="stop-import" onPress={session.stopImport}>{t('taskImport.stop')}</Button><ToTasks /></>}>
      {t('taskImport.reading.count', { count: read })}
    </PageState>
  );
}

function Counts({ outcome: { counts, damaged = [], noComments = 0, source } }) {
  const { t } = useInterface();
  const shown = [...ALWAYS, ...WHEN_THERE.filter((name) => counts[name] > 0)];
  return (
    <Section id="received" title={t('taskImport.received', { count: counts.received })}>
      <Tiles>
        {shown.map((name) => (
          <Frame key={name} well card data={{ count: name }}>
            <Heading level={3}>{t(`taskImport.count.${name}`, { count: counts[name] })}</Heading>
            <Words quiet>{t(`taskImport.count.${name}.say`, { keys: damaged.map((key) => `#${key}`).join(', ') })}</Words>
          </Frame>
        ))}
      </Tiles>
      {source === 'project' && <Message tone="unmeasured">{t('taskImport.board.moved')}</Message>}
      {source === 'project' && counts.unseen > 0 && <Message tone="unmeasured">{t('taskImport.unseen.ask')}</Message>}
      {noComments > 0 && <Message tone="warning">{t('taskImport.no-comments', { count: noComments })}</Message>}
      {counts.new === 0 && counts.present > 0 && <Message tone="success">{t('taskImport.nothing-new')}</Message>}
      {counts.new + counts.present === 0 && <Message id="nothing-taken" tone="warning">{t('taskImport.nothing-taken')}</Message>}
    </Section>
  );
}

/** A reading that stopped: why, from when it can go on, and the one thing to do. */
function Part({ outcome }) {
  const { t, session, state } = useInterface();
  const until = outcome.until ? ` ${t('taskImport.until', { time: when(outcome.until, state.settings.language) })}` : '';
  // When the change of the list is the only reason, it is what is said; a limit or a stop is said before it.
  const why = outcome.moved && outcome.reason === 'unexpected-answer' ? t('taskImport.moved') : `${t(`taskImport.reason.${outcome.reason}`)}${until}`;
  return (
    <PageState id="part" kind="error" level={2} title={t('taskImport.part')} kept={t(outcome.moved ? 'taskImport.part.moved' : 'taskImport.part.kept')}
      actions={outcome.canResume && <Button id="resume-import" primary starts="taskImport.resume" onPress={session.resumeImport}>{t('taskImport.resume')}</Button>}>
      {why}
    </PageState>
  );
}

/** Screen E-04: what arrived. */
function Arrived({ outcome }) {
  const { t, session, state } = useInterface();
  const openFirst = async () => { await session.openTask(outcome.open); await session.show('task'); };
  return (
    <Panels>
      <Panel as="main">
        {outcome.ended === 'part' && <Part outcome={outcome} />}
        <Counts outcome={outcome} />
      </Panel>
      <Panel as="side">
        <Section id="next-task" title={t('taskImport.again')}>
          {outcome.open && <Button id="open-imported" primary={outcome.ended === 'done'} onPress={openFirst}>{t('taskImport.open')}</Button>}
          <ToTasks />
          <Words>{t('taskImport.again.say')}</Words>
          <Button id="import-again" starts="taskImport.start" onPress={session.startImport}>{t('taskImport.again')}</Button>
          {outcome.at && <Words quiet small>{t('taskImport.last', { time: when(outcome.at, state.settings.language) })}</Words>}
          <Button id="choose-import" onPress={session.chooseImportAgain}>{t('taskImport.change')}</Button>
        </Section>
        <Who />
      </Panel>
    </Panels>
  );
}

function Body({ view }) {
  const { t, session } = useInterface();
  if (view?.running) return <Reading read={view.read ?? 0} />;
  if (view?.outcome?.counts) return <Arrived outcome={view.outcome} />;
  if (!view?.ways) return <PageState id="asking" kind="loading" level={2} title={t('taskImport.asking')} />;
  if (view.ways.state !== 'read') return <NoWays ways={view.ways} />;
  return (
    <>
      {view.outcome && <Message id="nothing-read" tone="warning" role="alert">{`${t('taskImport.ended.failed')} ${t(`taskImport.reason.${view.outcome.reason}`)}`}</Message>}
      <Choose view={view} />
    </>
  );
}

export default function ImportScreen() {
  const { state: { project, example, taskImport } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  return <Body view={taskImport} />;
}
