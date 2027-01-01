import { STEPS } from '../../core/tasks/steps.mjs';
import { PLATFORM_NAMES } from '../../core/tasks/write-dialog.mjs';
import { Button, Choice, Difference, ExampleNote, Fields, Frame, List, Message, OpenProject, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { ByWhom, Line, PageState } from '../../ui/task-pieces.jsx';

/** What is said of states that were found one by one, and not in a list of them all (Jira), has a text of its own. */
const wordOf = ({ isFound }, name) => `taskStates.${name}${isFound ? '.found' : ''}`;

/** A board with at most this many options cannot tell the steps apart well (screen E-03). */
const FEW = 3;

/** Why nothing can be matched, and the one thing to do about it. */
function Nothing({ id, kind, title, say, children }) {
  return <PageState id={id} kind={kind} level={2} title={title} actions={children}>{say}</PageState>;
}

function Steps({ page, choice }) {
  const { t, session } = useInterface();
  const options = [{ value: '', text: t('taskStates.unmatched') }, ...page.options.map((one) => ({ value: one, text: one }))];
  return (
    <Section id="states" title={t('taskStates.states')}>
      {page.boards.length > 1 && <Choice name="state-board" label={t('taskStates.board')} value={page.board.id} options={page.boards.map(({ id, name }) => ({ value: id, text: name }))} onChange={session.readStates} />}
      <Message tone="info">{t(`taskStates.from.${page.source}`)}</Message>
      {page.isFound && <Message id="found" tone="info">{t('taskStates.found')}</Message>}
      {page.partly && <Message id="partly" tone="unmeasured" body={<><Words>{t('taskStates.partly')}</Words><Words>{t(`taskImport.reason.${page.partly}`, { platform: PLATFORM_NAMES[page.provider] })}</Words></>} />}
      <Fields>
        {STEPS.map((step) => <Choice key={step} name={`state-${step}`} label={t(`task.step.${step}`)} value={choice.map[step] ?? ''} options={options} onChange={(state) => session.chooseState(step, state)} />)}
      </Fields>
    </Section>
  );
}

/** The states that no step is written as: each can still be read as a step, or stay not recognised. */
function Outside({ page, choice }) {
  const { t, session } = useInterface();
  const taken = new Set(Object.values(choice.map));
  const states = [...(page.options ?? []).filter((state) => !taken.has(state)), ...page.extra];
  if (states.length === 0 && page.gone.length === 0) return null;
  const meanings = [{ value: '', text: t('taskStates.unknown-step') }, ...STEPS.map((step) => ({ value: step, text: t(`task.step.${step}`) }))];
  const count = (state) => (page.counts ? t('taskStates.means.count', { count: page.counts[state] ?? 0 }) : t('taskStates.means.unknown'));
  return (
    <Section id="outside" title={t('taskStates.outside')}>
      {states.map((state, i) => <Choice key={state} name={`other-${i}`} label={t('taskStates.means', { state })} hint={count(state)} value={choice.others[state] ?? ''} options={meanings} onChange={(step) => session.chooseMeaning(state, step)} />)}
      {page.gone.length > 0 && <Message tone="warning">{t('taskStates.gone', { states: page.gone.join(', ') })}</Message>}
    </Section>
  );
}

function FewOptions({ page }) {
  const { t, session } = useInterface();
  if (page.isFound || page.options.length > FEW) return null;
  return (
    <Section id="few" title={t('taskStates.few', { count: page.options.length })}>
      <Words>{t('taskStates.few.say')}</Words>
      <Row><Button id="states-again" starts="taskStates.read" onPress={() => session.readStates()}>{t('taskStates.again')}</Button></Row>
    </Section>
  );
}

/** What is different from what the others have, and from the delivery file. */
/** Where the delivery file says something else. */
function Disagreements({ list = [] }) {
  const { t } = useInterface();
  return list.map(({ state, delivery, steps }) => <Message key={state} tone="warning">{t('taskStates.disagree', { state, word: delivery, steps: steps.map((step) => t(`task.step.${step}`)).join(', ') })}</Message>);
}

function Warnings({ page }) {
  const { t } = useInterface();
  return (
    <>
      {page.differs === true && <Message tone="warning">{t('taskStates.differs')}</Message>}
      {page.differs === null && <Message tone="unmeasured">{t('taskStates.differs.unknown')}</Message>}
      <Disagreements list={page.disagreements} />
    </>
  );
}

function Same({ page, choice }) {
  const { t } = useInterface();
  const shared = [...new Set(Object.values(choice.map))].filter(Boolean)
    .map((state) => [state, STEPS.filter((step) => choice.map[step] === state)]).filter(([, steps]) => steps.length > 1);
  return (
    <Section id="same" title={t(wordOf(page, 'same'))}>
      {shared.length === 0 ? <Words>{t('taskStates.same.none')}</Words> : (
        <>
          {shared.map(([state, steps]) => <Line key={state} title={state} under={steps.map((step) => t(`task.step.${step}`)).join(', ')} />)}
          <Words quiet>{t('taskStates.same.say')}</Words>
        </>
      )}
    </Section>
  );
}

function Side({ page, choice }) {
  const { t, session } = useInterface();
  return (
    <>
      <Section id="go" title={t('taskStates.title')} calls>
        <Button id="preview-states" primary starts="taskStates.preview" onPress={session.previewStates}>{t('taskStates.save')}</Button>
        <Words quiet small>{t('taskStates.save.see')}</Words>
      </Section>
      <Same page={page} choice={choice} />
      <Section id="know" title={t('taskStates.know')}><List kind="bullets" items={['taskStates.know.local', wordOf(page, 'know.closed'), wordOf(page, 'know.nothing')].map((one) => ({ key: one, content: <Words>{t(one)}</Words> }))} /></Section>
      <ByWhom id="who" title={t('taskStates.who')} items={[{ key: 'program', kind: 'agent', word: t('taskStates.who.word'), say: t(wordOf(page, 'who.say')) }]} />
    </>
  );
}

/** The difference before the question of the system, with what would stay unrecognised. */
function Review({ page, review }) {
  const { t, session } = useInterface();
  return (
    <Panels>
      <Panel as="main">
        <Section id="review" title={t('taskStates.review')}>
          <Difference label={t('taskStates.difference')} lines={review.lines} />
          <Disagreements list={review.disagreements} />
          {review.unmatched.map(({ state, tasks }) => (tasks === 0 ? null : <Message key={state} tone="unmeasured">{tasks === null ? t('taskStates.left.unknown', { state }) : t('taskStates.left', { count: tasks, state })}</Message>))}
          <Message tone="info">{t(wordOf(page, 'know.nothing'))}</Message>
          <Row>
            <Button id="save-states" primary starts="taskStates.save" onPress={session.saveStates}>{t('taskStates.save')}</Button>
            <Button id="leave-states" onPress={session.leaveStates}>{t('taskStates.back')}</Button>
          </Row>
        </Section>
      </Panel>
    </Panels>
  );
}

function Changed({ review }) {
  const { t, session } = useInterface();
  return (
    <Frame>
      <PageState id="changed" kind="error" level={2} title={t('taskStates.changed')} kept={t('taskStates.changed.kept')}
        actions={<Button id="read-states" primary starts="taskStates.read" onPress={() => session.readStates()}>{t('taskStates.changed.look')}</Button>}>
        {t(`taskStates.changed.${review.where}`)}
      </PageState>
      <Difference label={t('taskStates.difference')} lines={review.lines} />
    </Frame>
  );
}

/** A board without the field, or no board: what an issue says can still be given a meaning. */
function NoOptions({ page, choice }) {
  const { t, session } = useInterface();
  return (
    <Panels>
      <Panel as="main">
        <Nothing id="no-field" kind="empty" title={t(page.board ? 'taskStates.no-field' : 'taskStates.no-board')} say={t('taskStates.no-field.say')}>
          <Button id="continue-states" onPress={() => session.show('tasks')}>{t('taskStates.continue')}</Button>
        </Nothing>
        <Warnings page={page} />
        <Outside page={page} choice={choice} />
      </Panel>
      <Panel as="side">
        <Section id="go" title={t('taskStates.title')} calls>
          <Button id="preview-states" primary starts="taskStates.preview" onPress={session.previewStates}>{t('taskStates.save')}</Button>
          <Words quiet small>{t('taskStates.save.see')}</Words>
        </Section>
      </Panel>
    </Panels>
  );
}

function Body({ view }) {
  const { t, session } = useInterface();
  if (!view) return <PageState id="reading" kind="loading" shape="lines" level={2} title={t('taskStates.reading')} />;
  const { page, choice, review } = view;
  if (page.state === 'no-platform') return <Nothing id="no-platform" kind="empty" title={t('taskStates.none')} say={t('taskStates.none.say')}><Button id="connect" primary onPress={() => session.show('connect')}>{t('taskImport.none.connect')}</Button></Nothing>;
  const again = <Button id="read-states" primary starts="taskStates.read" onPress={() => session.readStates()}>{t('taskStates.again')}</Button>;
  if (page.state === 'failed') return <Nothing id="failed" kind="error" title={t('taskStates.failed')} say={t(page.reason ? `taskImport.reason.${page.reason}` : `error.${page.error}`, { platform: PLATFORM_NAMES[page.provider] })}>{again}</Nothing>;
  if (page.state === 'unreadable') return <Nothing id="unreadable" kind="error" title={t('taskStates.unreadable')} say={t('taskStates.unreadable.say')}>{again}</Nothing>;
  if (review?.outcome === 'changed') return <Changed review={review} />;
  if (review) return <Review page={page} review={review} />;
  if (page.isFound && page.options.length === 0) return <Nothing id="no-states" kind="empty" title={t('taskStates.found.none')} say={t('taskStates.found.none.say')}><Button id="to-import" primary onPress={() => session.show('taskImport')}>{t('taskStates.found.import')}</Button></Nothing>;
  if (!page.options) return <NoOptions page={page} choice={choice} />;
  return (
    <Panels>
      <Panel as="main">
        <Warnings page={page} />
        <Steps page={page} choice={choice} />
        <Outside page={page} choice={choice} />
        <FewOptions page={page} />
      </Panel>
      <Panel as="side"><Side page={page} choice={choice} /></Panel>
    </Panels>
  );
}

export default function StatesScreen() {
  const { state: { project, example, taskStates } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  return <Body view={taskStates} />;
}
