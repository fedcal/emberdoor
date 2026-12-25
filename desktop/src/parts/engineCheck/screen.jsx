import { useState } from 'react';
import { readinessOf } from '../../core/engine/readiness.mjs';
import { inPlace } from '../../core/part.mjs';
import { isWorking } from '../../core/session.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Disclosure, Link, List, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState } from '../../ui/task-pieces.jsx';

const TONE = { ok: 'success', missing: 'danger', 'too-old': 'danger', 'not-known': 'unmeasured', later: 'unmeasured', seen: 'info' };
/** The remedies that are a command, which the person runs: the app shows it. */
const COMMANDS = { update: 'claude update', 'sign-in': 'claude auth login' };
const ASKED = ['claude --version', 'claude auth status', 'claude plugin list --json'];
/** How many plugins of others are named here. The page of the plugins has them all. */
const NAMED = 5;

const useSay = () => { const { t, state } = useInterface(); return { t, time: (iso) => when(iso, state.settings.language) }; };

function CheckAgain({ id = 'check-engine', primary }) {
  const { t, session } = useInterface();
  return <Button id={id} primary={primary} starts="engineCheck.look" onPress={session.checkEngine}>{t('engineCheck.again')}</Button>;
}

/** Where a person who has nothing to put right goes on: their task, the list of the tasks, or the first page. */
function useWayOn() {
  const { session, state, parts } = useInterface();
  const pages = inPlace(parts, 'main');
  const place = state.task && pages.includes('task') ? 'task' : pages.includes('tasks') ? 'tasks' : 'project';
  return [`engineCheck.do.go-on.${place}`, () => session.show(place)];
}

/** The one main button, with what it does said before it is pressed. What is wrong after it is named, and has no button. */
function Next({ found: { todo, then } }) {
  const { t, session } = useInterface();
  const [shown, setShown] = useState(false);
  const [on, goOn] = useWayOn();
  const show = () => setShown(true);
  const act = {
    install: session.openEngineGuide, update: show, 'sign-in': () => { show(); return session.signInToEngine(); },
    'check-again': session.checkEngine, 'go-on': goOn,
  }[todo] ?? (() => session.show('plugins'));
  const starts = { install: 'engineCheck.guide', 'sign-in': 'engineCheck.signIn', 'check-again': 'engineCheck.look' }[todo];
  return (
    <Section id="engine-step" calls={todo !== 'go-on'} title={t('engineCheck.next')}>
      <Words>{t(`engineCheck.say.${todo}`)}</Words>
      <Button id="engine-next" primary starts={starts} onPress={act}>{t(todo === 'go-on' ? on : `engineCheck.do.${todo}`)}</Button>
      {then.length > 0 && <Words quiet>{t('engineCheck.then', { names: then.map((id) => t(`engineCheck.${id}`)).join(', ') })}</Words>}
      {shown && COMMANDS[todo] && (
        <Stack space="tight" id="engine-command">
          <Words>{t(`engineCheck.command.${todo}`)}</Words>
          <Code framed>{COMMANDS[todo]}</Code>
          {todo === 'update' && <Words quiet>{t('engineCheck.command.packages')}</Words>}
          <Words quiet>{t('engineCheck.command.then')}</Words>
        </Stack>
      )}
    </Section>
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
      <Words quiet small>{t(facts.inProject ? 'engineCheck.at.project' : 'engineCheck.at.home', { time: time(facts.at) })}</Words>
      {found.todo !== 'check-again' && <CheckAgain />}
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
  const { t, session } = useInterface();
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
      <Link id="engine-plugins" onPress={() => session.show('plugins')}>{t('engineCheck.others.all')}</Link>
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
      <WorksAnyway />
      <Waits />
    </>
  );
}

export default function EngineCheckScreen() {
  const { t, state } = useInterface();
  const { engineCheck: check } = state;
  if (!check) return isWorking(state, 'engineCheck.look') ? <PageState id="engine-loading" level={2} kind="loading" title={t('engineCheck.looking')} /> : <CheckAgain primary />;
  const { facts } = check;
  const found = readinessOf(facts);
  if (found.kind !== 'checked') return <NoAnswer check={check} kind={found.kind} />;
  return (
    <Panels>
      {/* Another thing to do is another step: what was opened for the one before is closed. */}
      <Panel as="main"><Next key={found.todo} found={found} /><SixChecks facts={facts} found={found} /><Unprotected found={found} /></Panel>
      <Panel as="side">
        {found.todo !== 'go-on' && <><WorksAnyway missing={facts.claude.state === 'absent'} /><Waits /></>}
        <Others facts={facts} />
      </Panel>
    </Panels>
  );
}
