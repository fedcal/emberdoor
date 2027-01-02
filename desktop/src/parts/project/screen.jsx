import { doctorSummary } from '../../core/doctor-output.mjs';
import { isNewEnough } from '../../core/emberdoor-version.mjs';
import { FORMER, MARKETPLACES, SET_UP } from '../../core/identity.mjs';
import { canBeDecided } from '../../core/release.mjs';
import { heldIn, readingOf } from '../../core/remote-view.mjs';
import { visible } from '../../core/plain.mjs';
import { isWorking } from '../../core/session.mjs';
import { when } from '../../core/when.mjs';
import { Awaited, Badge, Button, Code, Environments, ExampleNote, ExampleOffer, Frame, Heading, isInTrouble, Link, List, Message, NextStep, NoFacts, OpenProject, Panel, Panels, ReleaseWay, Row, Section, Stack, Tiles, WaitsForYou, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const STATE_TONE = { found: 'success', old: 'warning', absent: 'warning', unknown: 'neutral' };
/** What needs the person first. */
const FIRST = ['fail', 'cnm', 'note', 'ok'];
const VERDICT_TONE = { passed: 'success', failed: 'danger', 'not-set-up': 'info', 'not-measured': 'unmeasured', unreadable: 'warning', 'not-run': 'neutral' };
const CHECK_TONE = { ok: 'success', fail: 'danger', cnm: 'unmeasured', note: 'info' };

/**
 * Where a plugin comes from, when that says something: another marketplace than ours, or the earlier name of ours.
 * Claude Code keeps the name a marketplace was added with, so an updated plugin can still be in the earlier one.
 */
function Origin({ found: { marketplace, plugin, former, version } }) {
  const { t } = useInterface();
  if (!marketplace) return null;
  // The same pairs that the computer side accepts: a plugin with its earlier name was never in the present marketplace.
  const ours = former ? marketplace === FORMER.marketplace : MARKETPLACES.includes(marketplace);
  return (
    <>
      {(former || !ours) && <Words quiet>{t('project.emberdoor.marketplace', { marketplace: visible(marketplace) })}</Words>}
      {/* Anybody can give a marketplace the usual name, so this is a hint and no proof. */}
      {!ours && <Message tone="warning">{t('project.emberdoor.other-marketplace')}</Message>}
      {former && ours && !isNewEnough(version) && <><Words quiet>{t('project.emberdoor.former', { found: visible(plugin) })}</Words><Code framed>{`claude plugin marketplace update ${FORMER.marketplace}`}</Code></>}
    </>
  );
}

/** Whether the plugin that was found is on: 'on', 'off' or 'unknown'. Null for the other programs, which have no such state. */
function onOf(name, { state, enabled, elsewhere }) {
  if (name !== 'emberdoor' || state !== 'found') return null;
  if (elsewhere) return 'elsewhere';
  return { true: 'on', false: 'off' }[enabled] ?? 'unknown';
}
/** What a plugin that is not on says. */
const NOT_ON = { elsewhere: 'project.emberdoor.elsewhere', off: 'project.emberdoor.disabled', unknown: 'project.emberdoor.state-unknown' };
/** Found is good news only for a program that works: a plugin that is off, or may be, does not have the colour of it. */
const NOT_ON_TONE = { elsewhere: 'neutral', off: 'neutral', unknown: 'unmeasured' };

function Program({ name, found, children }) {
  const { t } = useInterface();
  const on = onOf(name, found);
  // While a Claude Code that did not answer is still there no other is started: only a new start of the app asks again.
  const isLate = name !== 'node' && found.state === 'unknown' && found.reason === 'timeout';
  const cannotAsk = found.reason === 'cannot-ask' ? 'cannot-ask' : found.state;
  const help = found.state === 'found' ? NOT_ON[on] && t(NOT_ON[on]) : t(`project.${name}.${cannotAsk}`);
  return (
    <Frame role="listitem" well card space="tight" data={{ program: name, state: found.state, ...(on && { on }) }}>
      <Heading level={3}>{t(`project.${name}`)}</Heading>
      <Row><Badge tone={NOT_ON_TONE[on] ?? STATE_TONE[found.state]}>{t(`project.state.${found.state}`)}</Badge>{found.version && <Words>{t('project.version', { version: found.version })}</Words>}</Row>
      {help && <Words quiet>{help}{isLate && ` ${t('project.claude.late')}`}</Words>}
      <Origin found={found} />
      {children}
    </Frame>
  );
}

function Programs() {
  const { t, session, state } = useInterface();
  const { programs } = state;
  if (!programs) return isWorking(state, 'project.inspect') ? <Awaited title={t('project.looking')} shape="tiles" /> : <Button id="look-again" starts="project.inspect" onPress={session.look}>{t('project.look')}</Button>;
  return (
    <>
      <Tiles role="list">
        <Program name="claude" found={programs.claude}>
          {programs.claude.state === 'found' && <Button id="start-claude" starts="project.startClaude" onPress={session.openClaude}>{t('project.claude.start')}</Button>}
        </Program>
        <Program name="emberdoor" found={programs.emberdoor} />
        <Program name="node" found={programs.node} />
      </Tiles>
      <Button id="look-again" starts="project.inspect" onPress={session.look}>{t('project.look')}</Button>
    </>
  );
}

/** Whether there is a button that opens Claude Code in the project. */
const canOpenClaude = ({ programs }) => programs?.claude.state === 'found';

/** The one thing to do in a project that is not set up. The person does it, in Claude Code: the app only opens it. */
function SetUp({ kind, primary }) {
  const { t, session, state } = useInterface();
  return (
    <Stack id="set-up">
      <Words>{t(`doctor.set-up.${kind}`)}</Words>
      <Code framed>{SET_UP}</Code>
      {canOpenClaude(state) && <Row><Button id="set-up-claude" primary={primary} starts="project.startClaude" onPress={session.openClaude}>{t('project.claude.start')}</Button></Row>}
      <Words quiet>{t('doctor.set-up.writes')}</Words>
    </Stack>
  );
}

function DoctorResult({ doctor, primary }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const line = ({ status, label, detail }, i) => ({
    key: i, data: { check: status },
    content: <><Badge tone={CHECK_TONE[status]}>{t(`doctor.${status}`)}</Badge><Words meaning={{ language: 'en' }}>{label}</Words>{detail && <Code>{detail}</Code>}</>,
  });
  return (
    <Stack id="doctor-result" data={{ verdict: doctor.verdict }}>
      <Message tone={VERDICT_TONE[doctor.verdict]}>{t(...doctorSummary(doctor))}</Message>
      {doctor.install && <Code framed>{doctor.install}</Code>}
      {(doctor.install || doctor.reason === 'elsewhere-former') && <Link id="doctor-plugins-page" onPress={() => session.show('plugins')}>{t('doctor.plugins-page')}</Link>}
      {doctor.setUp && <SetUp kind={doctor.setUp} primary={primary} />}
      {doctor.verdict !== 'not-run' && <Words quiet>{doctor.examined ? t('doctor.examined', { folder: doctor.examined.folder }) : t('doctor.examined.unknown')}</Words>}
      {doctor.at && <Words quiet>{t('doctor.at', { time: when(doctor.at, language, 'hour') })}</Words>}
      {doctor.checks.length > 0 && <><Words quiet>{t('doctor.english')}</Words><List kind="lines" items={doctor.checks.toSorted((a, b) => FIRST.indexOf(a.status) - FIRST.indexOf(b.status)).map(line)} /></>}
      {doctor.unparsed.length > 0 && <><Heading level={3}>{t('doctor.unparsed')}</Heading><Code>{doctor.unparsed.join('\n')}</Code></>}
    </Stack>
  );
}

const RUN = 'M8 5.5l10 6.5-10 6.5z';
/** What a person can do in any project, so it comes first. It is the main thing to do until nothing in it fails. */
function Checks({ primary, lead }) {
  const { t, session, state } = useInterface();
  const { doctor } = state;
  // In a project that is not set up, running the same checks again is not the thing to do.
  const isToSetUp = Boolean(doctor?.setUp) && canOpenClaude(state);
  return (
    <Section id="doctor" lead={lead} title={t('doctor.title')}>
      <Words quiet>{t('doctor.explain')}</Words>
      <Button id="run-doctor" primary={primary && !isToSetUp} icon={RUN} starts="project.doctor" onPress={session.runDoctor}>{t('doctor.run')}</Button>
      {doctor && <DoctorResult doctor={doctor} primary={primary && isToSetUp} />}
    </Section>
  );
}

function ProjectFolder() {
  const { t, session, state: { project, delivery } } = useInterface();
  const seeEnvironments = async () => { await session.show('cycle'); session.moveTo('environments'); };
  return (
    <Section id="folder" title={t('project.folder')}>
      <Words>{visible(project.path)}</Words>
      {delivery?.environments.length > 0 && <Link id="see-environments" onPress={seeEnvironments}>{t('cycle.see-environments')}</Link>}
      <Button id="choose" onPress={session.chooseProject}>{t('project.change')}</Button>
    </Section>
  );
}

/** What waits comes first, whole; the decision itself is on its own page. */
function ExampleHome() {
  const { t, session, state: { cycle } } = useInterface();
  const waiting = cycle.promotions.filter(canBeDecided);
  const card = (item, i) => {
    const { id, version, from, to } = item;
    const open = async () => { await session.show('approvals'); session.moveTo(`title-${id}`); };
    return (
      <Frame key={id} role="article" labelledBy={`home-${id}`} calls={i === 0}>
        <Heading level={3} id={`home-${id}`}>{t('approvals.promotion', { version, from, to })}</Heading>
        <ReleaseWay item={item} answers={i === 0} />
        <Button id={`decide-${id}`} primary={i === 0} name={t('cycle.decide.name', { version, to })} onPress={open}>{t('cycle.decide')}</Button>
      </Frame>
    );
  };
  return <><ExampleNote /><Section bare id="waits" title={t(waiting.length > 0 ? 'project.waits' : 'project.waits.none')}>{waiting.map(card)}</Section></>;
}

export default function HomeScreen() {
  const { t, state } = useInterface();
  const { project, example, delivery, doctor } = state;
  if (example) return <ExampleHome />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel><Panel as="side"><ExampleOffer /></Panel></Panels>;
  const called = heldIn(readingOf(state)).mine.length > 0;
  const checked = ['passed', 'not-measured'].includes(doctor?.verdict);
  return (
    <Panels>
      <Panel as="main">
        {delivery && isInTrouble(delivery) && <NoFacts />}
        <WaitsForYou />
        <Checks lead={!called} primary={!called && !checked} />
        <NextStep primary={!called && checked} />
        {delivery?.state === 'found' && <Environments />}
        <Section id="installed" title={t('project.installed')}><Programs /></Section>
      </Panel>
      <Panel as="side"><ProjectFolder /><ExampleOffer /></Panel>
    </Panels>
  );
}
