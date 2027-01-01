import { canBeByRule, NAMES } from '../../core/tasks/automatic.mjs';
import { plain } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Choice, Code, Difference, ExampleNote, Facts, Fields, List, Message, OpenProject, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, NextBand, PageState } from '../../ui/task-pieces.jsx';
import { changedIn } from './part.mjs';

/** The steps that have no choice: no file can let them go by themselves. */
const ALWAYS = ['ask-analysis', 'approve', 'start', 'merge', 'delete-branch', 'publish', 'trial-ok', 'trial-back', 'go-live'];
/** The names that let nothing go: no part of the app sends them yet. */
const lets = (name) => canBeByRule({ kind: 'state', because: name });
const word = (how) => (how === 'ask' ? 'taskRules.ask' : 'taskRules.alone');
const bullets = (t, keys) => <List kind="bullets" items={keys.map((key) => ({ key, content: <Words>{t(key)}</Words> }))} />;

/** What is known of the file of the group, on the main branch: `read`, `absent`, `local` when it is only in the folder, or `unknown`. */
function groupState({ state, wasRead, file }) {
  if (!wasRead || state === 'damaged' || state === 'newer') return 'unknown';
  if (state !== 'absent') return 'read';
  return file.state === 'read' ? 'local' : 'absent';
}

function TheGroup({ name, page, choice, known }) {
  const { t, session } = useInterface();
  if (known === 'unknown') return <><Words strong>{t('taskRules.group')}</Words><Badge tone="unmeasured">{t('taskRules.unknown')}</Badge></>;
  if (known === 'absent') return <><Words strong>{t('taskRules.group')}</Words><Words quiet>{t('taskRules.group.none')}</Words></>;
  // Without a file in the folder there is nothing to write the choice into.
  if (page.file.state !== 'read') return <><Words strong>{t('taskRules.group')}</Words><Words>{t(word(page.group[name]))}</Words></>;
  return <Choice inSight name={`group-${name}`} within={`rule-${name}`} label={t('taskRules.group')} value={choice[name] ?? page.file.choice[name]}
    options={[{ value: 'ask', text: t('taskRules.ask') }, { value: 'alone-and-tell', text: t('taskRules.alone') }]} onChange={(how) => session.chooseGroupRule(name, how)} />;
}

function Mine({ name, page, known }) {
  const { t, session } = useInterface();
  const fixed = (key) => <><Words strong>{t('taskRules.you')}</Words><Words quiet>{t(key)}</Words></>;
  if (known === 'absent') return fixed('taskRules.you.no-group');
  if (known !== 'unknown' && page.group[name] === 'ask' && !page.mine[name]) return fixed('taskRules.you.as-careful');
  return <Choice inSight name={`mine-${name}`} within={`rule-${name}`} label={t('taskRules.you')} value={page.mine[name] ?? 'group'}
    options={[{ value: 'group', text: t('taskRules.as-group') }, { value: 'ask', text: t('taskRules.ask') }]} onChange={(how) => session.chooseMyRule(name, how === 'group' ? null : how)} />;
}

function Rule({ name, page, choice, known }) {
  const { t } = useInterface();
  const now = page.how[name];
  const waits = known === 'read' && page.file.state === 'read' && page.file.choice[name] !== page.group[name];
  return (
    <>
      <Line title={<Words strong id={`rule-${name}-label`}>{t(`taskRules.when.${name}`)}</Words>} under={t(`taskRules.what.${name}`)}
        end={<><Words quiet small>{t('taskRules.now')}</Words><Badge tone={now === 'ask' ? 'neutral' : 'info'} data={{ now: name }}>{t(word(now))}</Badge></>} />
      {!lets(name) && <Words quiet small>{t('taskRules.not-yet')}</Words>}
      <Fields>
        <Stack space="tight"><TheGroup name={name} page={page} choice={choice} known={known} /></Stack>
        <Stack space="tight"><Mine name={name} page={page} known={known} /></Stack>
      </Fields>
      {waits && <Words quiet small>{t('taskRules.waits')}</Words>}
    </>
  );
}

function Stopped({ page }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const open = async (id) => { await session.openTask(id); await session.show('task'); };
  return page.stopped.map(({ name, task, at, outcome }, i) => {
    const key = plain(task.slice(task.indexOf('#') + 1));
    return (
      <Message key={`${name}-${task}`} id={`rules-stopped-${i}`} tone="warning" body={(
        <>
          <Words>{t('taskRules.stopped', { rule: t(`taskRules.when.${name}`), key, when: when(at, language) })}</Words>
          <Words>{t(`taskRules.stopped.${['refused', 'unknown'].includes(outcome) ? outcome : outcome === null ? 'unheard' : 'not-done'}`, { key })}</Words>
          <Row><Button id={`open-stopped-${i}`} onPress={() => open(task)}>{t('taskRules.open', { key })}</Button></Row>
        </>
      )} />
    );
  });
}

/** What stands over the choices: why they cannot be trusted or made, and what to do about it. */
function Top({ page, known }) {
  const { t, session } = useInterface();
  const write = <Button id="rules-approvers" primary onPress={() => session.show('taskApprovers')}>{t('taskRules.write-approvers')}</Button>;
  if (known === 'unknown') {
    const why = page.wasRead ? 'taskRules.unread.damaged' : 'taskRules.unread.say';
    return <PageState id="rules-unread" kind="unknown" word={t('taskRules.unknown')} title={t('taskRules.unread')} actions={<Button id="read-rules" primary starts="taskRules.read" onPress={session.readRules}>{t('taskRules.again')}</Button>}>{t(why, { branch: page.branch ?? '' })}</PageState>;
  }
  if (known === 'absent') return <PageState id="rules-absent" kind="empty" word={t('taskRules.absent.word')} title={t('taskRules.absent')} actions={write} kept={t('taskRules.file')}>{t('taskRules.absent.say')}</PageState>;
  if (known === 'local') return <Message id="rules-local" tone="info">{t('taskRules.local')}</Message>;
  if (page.state === 'empty') return <Message id="rules-nobody" tone="warning" body={<><Words>{t('taskRules.nobody')}</Words><Row>{write}</Row></>} />;
  return null;
}

function Save({ view }) {
  const { t, session } = useInterface();
  const count = Object.keys(changedIn(view)).length;
  return (
    <NextBand id="rules-save" title={t('tasks.next')} say={t(count > 0 ? 'taskRules.see.changed' : 'taskRules.see.mine', { count })} why={count > 0 ? null : t('taskRules.see.same')}>
      <Button id="preview-rules" primary disabled={count === 0} meaning={{ describedBy: count > 0 ? undefined : 'rules-save-why' }} starts="taskRules.preview" onPress={session.previewRules}>{t('taskRules.see')}</Button>
    </NextBand>
  );
}

function Side({ page }) {
  const { t, session } = useInterface();
  const alone = NAMES.filter((name) => page.how[name] !== 'ask').length;
  const of = (count) => t('taskRules.of', { count, all: NAMES.length });
  return (
    <>
      <Section id="rules-now" title={t('taskRules.now')}>
        <Facts pairs={[[t('taskRules.alone'), of(alone)], [t('taskRules.ask'), of(NAMES.length - alone)], [t('taskRules.always'), String(ALWAYS.length)]]} />
      </Section>
      <Section id="rules-two" title={t('taskRules.two')}><Facts pairs={[[t('taskRules.ask'), t('taskRules.two.ask')], [t('taskRules.alone'), t('taskRules.two.alone')]]} /></Section>
      <Section id="rules-stops" title={t('taskRules.stops')}>{bullets(t, ['taskRules.stops.asks', 'taskRules.stops.retry', 'taskRules.stops.closed'])}</Section>
      <Section id="rules-people" title={t('taskRules.people')}><Row><Button id="rules-people-open" onPress={() => session.show('taskApprovers')}>{t('taskRules.write-approvers')}</Button></Row></Section>
    </>
  );
}

function Review({ view }) {
  const { t, session } = useInterface();
  const { page, review } = view;
  const changes = Object.entries(changedIn(view)).map(([name, how]) => [t(`taskRules.when.${name}`), t('taskRules.from-to', { from: t(word(page.file.choice[name])), to: t(word(how)) })]);
  return (
    <Panels>
      <Panel as="main">
        <Section id="rules-review" title={t('taskRules.review')} calls>
          <Code framed>{`${review.folder}/tasks.json`}</Code>
          <Difference label={t('taskRules.review')} lines={review.lines} />
          <Facts pairs={changes} />
          <Words>{t('taskRules.review.say')}</Words>
          <Row>
            <Button id="save-rules" primary starts="taskRules.save" onPress={session.saveRules}>{t('taskRules.save')}</Button>
            <Button id="leave-rules" onPress={session.leaveRules}>{t('taskRules.not-now')}</Button>
          </Row>
        </Section>
      </Panel>
    </Panels>
  );
}

function Body({ view }) {
  const { t, session } = useInterface();
  if (!view) return <PageState id="rules-reading" kind="loading" shape="lines" level={2} title={t('taskRules.reading')} />;
  const { page, choice, review, written } = view;
  if (page.state === 'failed') return <PageState id="rules-failed" kind="error" level={2} title={t('taskRules.failed')} actions={<Button id="read-rules" primary onPress={session.readRules}>{t('taskRules.again')}</Button>}>{t(`error.${page.error}`)}</PageState>;
  if (review) return <Review view={view} />;
  const known = groupState(page);
  const rules = (names) => <List kind="lines" items={names.map((name) => ({ key: name, content: <Rule name={name} page={page} choice={choice} known={known} />, data: { rule: name } }))} />;
  return (
    <>
      <Stopped page={page} />
      <Top page={page} known={known} />
      {written && <Message id="rules-written" tone="success" role="status">{t('taskRules.written')}</Message>}
      {!page.mineRead && <Message tone="unmeasured">{t('taskRules.mine.unread')}</Message>}
      <Panels>
        <Panel as="main">
          <Section id="rules-state" title={t('taskRules.state')}>
            <Words quiet small>{t('taskRules.state.say')}</Words>
            {rules(NAMES.filter((name) => name !== 'done'))}
          </Section>
          <Section id="rules-close" title={t('taskRules.close')}>{rules(['done'])}</Section>
          {(known === 'read' || known === 'local') && <Save view={view} />}
          <Section id="rules-always" title={t('taskRules.always')}>
            <Words>{t('taskRules.always.say')}</Words>
            <List kind="lines" items={ALWAYS.map((step) => ({ key: step, content: <Line title={t(`taskRules.always.${step}`)} under={t(`taskRules.always.${step}.why`)} end={[<Badge key="yes" tone="warning">{t('taskRules.always')}</Badge>]} /> }))} />
          </Section>
        </Panel>
        <Panel as="side"><Side page={page} /></Panel>
      </Panels>
    </>
  );
}

export default function RulesScreen() {
  const { state: { project, example, taskRules } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  return <Body view={taskRules} />;
}
