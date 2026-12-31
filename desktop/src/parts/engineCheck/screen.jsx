import { useState } from 'react';
import { readinessOf } from '../../core/engine/readiness.mjs';
import { personCommands } from '../../core/plugin-list.mjs';
import { isWorking } from '../../core/session.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Disclosure, Frame, Link, List, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState } from '../../ui/task-pieces.jsx';

const TONE = { ok: 'success', missing: 'danger', 'too-old': 'danger', 'not-known': 'unmeasured', later: 'unmeasured', seen: 'info' };
/** The remedies that are a command, which the person runs: the app shows it. */
const COMMANDS = { update: () => ['claude update'], 'sign-in': () => ['claude auth login'], 'for-person': personCommands };
const ASKED = ['claude --version', 'claude auth status', 'claude plugin list --json'];
/** How many plugins of others are named here. The page of the plugins has them all. */
const NAMED = 5;

const useSay = () => { const { t, state } = useInterface(); return { t, time: (iso) => when(iso, state.settings.language) }; };

function CheckAgain({ id = 'check-engine', primary }) {
  const { t, session } = useInterface();
  return <Button id={id} primary={primary} starts="engineCheck.look" onPress={session.checkEngine}>{t('engineCheck.again')}</Button>;
}

/** Where a person came from and goes on: their task, the list of the tasks, or the first page. A page can be there without an entry in the menu. */
function useWayBack() {
  const { session, state, parts } = useInterface();
  const isThere = (id) => parts.some((part) => part.id === id && part.screen);
  const place = state.task && isThere('task') ? 'task' : isThere('tasks') ? 'tasks' : 'project';
  return [`engineCheck.do.go-on.${place}`, () => session.show(place)];
}

/** The foot of the page. `back` is false where the main button already goes there. */
function Ways({ back = true }) {
  const { t, session } = useInterface();
  const [name, goBack] = useWayBack();
  return (
    <Row>
      {back && <Link id="engine-back" onPress={goBack}>{t(name)}</Link>}
      <Link id="engine-plugins" onPress={() => session.show('plugins')}>{t('engineCheck.all-plugins')}</Link>
    </Row>
  );
}

/** The one main button, with what it does said before it is pressed. What is wrong after it is named, and has no button. */
function Next({ found: { todo, then }, plugins }) {
  const { t, session } = useInterface();
  const [shown, setShown] = useState(false);
  const [on, goOn] = useWayBack();
  const show = () => setShown(true);
  const act = {
    install: session.openEngineGuide, update: show, 'for-person': show, 'sign-in': () => { show(); return session.signInToEngine(); },
    'check-again': session.checkEngine, 'go-on': goOn,
  }[todo] ?? (() => session.show('plugins'));
  const starts = { install: 'engineCheck.guide', 'sign-in': 'engineCheck.signIn', 'check-again': 'engineCheck.look' }[todo];
  return (
    <Frame role="region" labelledBy="engine-step" calls={todo !== 'go-on'} space="tight">
      <Line title={<Words id="engine-step" quiet small>{t('engineCheck.next')}</Words>} under={<Words>{t(`engineCheck.say.${todo}`)}</Words>}
        end={<Row><Button id="engine-next" primary starts={starts} onPress={act}>{t(todo === 'go-on' ? on : `engineCheck.do.${todo}`)}</Button></Row>} />
      {then.length > 0 && <Words quiet>{t('engineCheck.then', { names: then.map((id) => t(`engineCheck.${id}`)).join(', ') })}</Words>}
      {shown && COMMANDS[todo] && (
        <Stack space="tight" id="engine-command">
          <Words>{t(`engineCheck.command.${todo}`)}</Words>
          {COMMANDS[todo](plugins).map((run) => <Code key={run} framed>{run}</Code>)}
          {todo === 'update' && <Words quiet>{t('engineCheck.command.packages')}</Words>}
          <Words quiet>{t('engineCheck.command.then')}</Words>
        </Stack>
      )}
    </Frame>
  );
}

function SixChecks({ facts, found }) {
  const { t, time } = useSay();
  const line = ({ id, state, why, values }) => ({
    key: id, data: { check: id, state },
    content: <Line title={t(`engineCheck.${id}`)} under={t(why === 'later' ? 'engineCheck.later' : `engineCheck.${id}.${why}`, values)} end={<Row><Badge tone={TONE[state]}>{t(`engineCheck.state.${state}`)}</Badge></Row>} />,
  });
  return (
    <Section id="engine-checks" title={t('engineCheck.six')}>
      <List kind="lines" items={found.rows.map(line)} />
      <Line title={<Words quiet small>{t(facts.inProject ? 'engineCheck.at.project' : 'engineCheck.at.home', { time: time(facts.at) })}</Words>}
        end={found.todo !== 'check-again' && <Row><CheckAgain /></Row>} />
      <Disclosure id="engine-asked" title={t('engineCheck.asked')}>
        <Stack space="tight"><Words>{t('engineCheck.asked.explain')}</Words>{ASKED.map((run) => <Code key={run} framed>{run}</Code>)}<Words quiet>{t('engineCheck.asked.key')}</Words></Stack>
      </Disclosure>
    </Section>
  );
}

const Points = ({ id, keys }) => {
  const { t } = useInterface();
  return <List id={id} kind="bullets" items={keys.map((key) => ({ key, content: <Words>{t(key)}</Words> }))} />;
};

function Unprotected({ found: { unprotected } }) {
  const { t } = useInterface();
  if (unprotected.length === 0) return null;
  return (
    <Section id="engine-unprotected" title={t('engineCheck.unprotected')}>
      <List kind="bullets" items={unprotected.map(({ id, floor }) => ({ key: id, data: { protection: id }, content: <Words>{t(`engineCheck.unprotected.${id}`, { version: floor })}</Words> }))} />
    </Section>
  );
}

/** When nothing is known of the engine: what never needs it. */
function WorksMeanwhile() {
  const { t } = useInterface();
  return <Section id="engine-works" title={t('engineCheck.meanwhile')}><Points keys={['engineCheck.meanwhile.tasks', 'engineCheck.meanwhile.read', 'engineCheck.meanwhile.merge']} /></Section>;
}

/** What works with no engine at all. `missing` is for a computer without the program. */
function WorksAnyway({ missing }) {
  const { t } = useInterface();
  const last = missing ? 'engineCheck.works.by-hand' : 'engineCheck.works.documents';
  return (
    <Section id="engine-works" title={t('engineCheck.works')}>
      <Points keys={['engineCheck.works.tasks', 'engineCheck.works.approve', 'engineCheck.works.merge', last]} />
    </Section>
  );
}

function Waits() {
  const { t } = useInterface();
  return <Section id="engine-waits" title={t('engineCheck.waits')}><Points keys={['engineCheck.waits.analyse', 'engineCheck.waits.develop', 'engineCheck.waits.talk']} /></Section>;
}

/** Those that are on, by name. Whether they look at the same moments as ours is said by the checks of the first page, and is not known here. */
function Others({ facts: { list } }) {
  const { t } = useInterface();
  const on = list.plugins.filter(({ ours, state }) => !ours && state === 'on');
  if (on.length === 0) return null;
  const more = on.length - NAMED;
  return (
    <Section id="engine-others" title={t('engineCheck.others')}>
      <Words>{t('engineCheck.others.stay')}</Words>
      <List kind="lines" items={on.slice(0, NAMED).map(({ name, marketplace }) => ({ key: `${name}@${marketplace}`, content: <Words strong>{name}</Words> }))} />
      {more > 0 && <Words quiet>{t('engineCheck.others.more', { count: more })}</Words>}
      <Row><Badge tone="unmeasured">{t('engineCheck.state.not-known')}</Badge></Row>
      <Words>{t('engineCheck.others.moments')}</Words>
      <Words quiet small>{t('engineCheck.others.no-wins')}</Words>
    </Section>
  );
}

/** Claude Code gave not even its version: it is there, and nothing more is known. */
function NoAnswer({ check: { facts, before }, kind }) {
  const { t, time } = useSay();
  return (
    <>
      <PageState id="engine-no-answer" level={2} kind={kind === 'silent' ? 'unknown' : 'error'} word={t(kind === 'silent' ? 'engineCheck.state.not-known' : 'engineCheck.stopped.word')} title={t(`engineCheck.${kind}`)}
        kept={before && t('engineCheck.before', { time: time(before) })} actions={<CheckAgain id="engine-next" primary />}>
        {t(`engineCheck.${kind}.explain`)}
      </PageState>
      <Words quiet small>{t('engineCheck.at', { time: time(facts.at) })}</Words>
      <WorksMeanwhile />
      <Ways />
    </>
  );
}

export default function EngineCheckScreen() {
  const { t, state } = useInterface();
  const { engineCheck: check } = state;
  if (!check) return isWorking(state, 'engineCheck.look') ? <PageState id="engine-loading" level={2} kind="loading" title={t('engineCheck.looking')} /> : <><Row><CheckAgain primary /></Row><Ways /></>;
  const { facts } = check;
  const found = readinessOf(facts);
  if (found.kind !== 'checked') return <NoAnswer check={check} kind={found.kind} />;
  return (
    <>
      <Panels>
        {/* Another thing to do is another step: what was opened for the one before is closed. */}
        <Panel as="main"><Next key={found.todo} found={found} plugins={facts.list.plugins} /><SixChecks facts={facts} found={found} /><Unprotected found={found} /></Panel>
        <Panel as="side">
          {found.todo !== 'go-on' && <><WorksAnyway missing={facts.claude.state === 'absent'} /><Waits /></>}
          <Others facts={facts} />
        </Panel>
      </Panels>
      <Ways back={found.todo !== 'go-on'} />
    </>
  );
}
