import { doctorSummary } from '../../core/doctor-output.mjs';
import { PRODUCT } from '../../core/identity.mjs';
import { isWorking } from '../../core/session.mjs';
import { Badge, Button, Code, Facts, Frame, Heading, List, Message, Row, Section, Stack, Tiles, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const STATE_TONE = { found: 'success', old: 'warning', absent: 'warning', unknown: 'neutral' };
/** What needs the person first. */
const FIRST = ['fail', 'cnm', 'note', 'ok'];
const VERDICT_TONE = { passed: 'success', failed: 'danger', 'not-measured': 'unmeasured', unreadable: 'warning', 'not-run': 'neutral' };
const CHECK_TONE = { ok: 'success', fail: 'danger', cnm: 'unmeasured', note: 'info' };

function Program({ name, found, children }) {
  const { t } = useInterface();
  const off = name === 'foundry' && found.state === 'found' && !found.enabled;
  const cannotAsk = found.reason === 'cannot-ask' ? 'cannot-ask' : found.state;
  const help = found.state === 'found' ? off && t('project.foundry.disabled') : t(`project.${name}.${cannotAsk}`);
  return (
    <Frame role="listitem" well card space="tight" data={{ program: name, state: found.state }}>
      <Heading level={3}>{t(`project.${name}`)}</Heading>
      <Row><Badge tone={STATE_TONE[found.state]}>{t(`project.state.${found.state}`)}</Badge>{found.version && <Words>{t('project.version', { version: found.version })}</Words>}</Row>
      {help && <Words quiet>{help}</Words>}
      {found.marketplace && <Words quiet>{t('project.foundry.marketplace', { marketplace: found.marketplace })}</Words>}
      {/* Anybody can give a marketplace the usual name, so this is a hint and no proof. */}
      {found.marketplace && found.marketplace !== PRODUCT.marketplace && <Message tone="warning">{t('project.foundry.other-marketplace')}</Message>}
      {children}
    </Frame>
  );
}

function Programs() {
  const { t, session, state } = useInterface();
  const { programs } = state;
  if (!programs) return isWorking(state, 'project.inspect') ? <Words quiet>{t('project.looking')}</Words> : <Button id="look-again" starts="project.inspect" onPress={session.look}>{t('project.look')}</Button>;
  return (
    <>
      <Tiles role="list">
        <Program name="claude" found={programs.claude}>
          {programs.claude.state === 'found' && <Button id="start-claude" starts="project.startClaude" onPress={session.openClaude}>{t('project.claude.start')}</Button>}
        </Program>
        <Program name="foundry" found={programs.foundry} />
        <Program name="node" found={programs.node} />
      </Tiles>
      <Button id="look-again" starts="project.inspect" onPress={session.look}>{t('project.look')}</Button>
    </>
  );
}

function DoctorResult({ doctor }) {
  const { t } = useInterface();
  const line = ({ status, label, detail }, i) => ({
    key: i, data: { check: status },
    content: <><Badge tone={CHECK_TONE[status]}>{t(`doctor.${status}`)}</Badge><Words meaning={{ language: 'en' }}>{label}</Words>{detail && <Code>{detail}</Code>}</>,
  });
  return (
    <Stack id="doctor-result" data={{ verdict: doctor.verdict }}>
      <Message tone={VERDICT_TONE[doctor.verdict]}>{t(...doctorSummary(doctor))}</Message>
      {doctor.checks.length > 0 && <><Words quiet>{t('doctor.english')}</Words><List kind="lines" items={doctor.checks.toSorted((a, b) => FIRST.indexOf(a.status) - FIRST.indexOf(b.status)).map(line)} /></>}
      {doctor.unparsed.length > 0 && <><Heading level={3}>{t('doctor.unparsed')}</Heading><Code>{doctor.unparsed.join('\n')}</Code></>}
    </Stack>
  );
}

export default function ProjectScreen() {
  const { t, session, state: { project, doctor } } = useInterface();
  const choose = <Button id="choose" primary={!project} onPress={session.chooseProject}>{t(project ? 'project.change' : 'project.choose')}</Button>;
  if (!project) return <><Words>{t('project.none')}</Words>{choose}</>;
  return (
    <>
      <Frame><Facts pairs={[[t('project.folder'), <><Words strong>{project.name}</Words><Words quiet>{project.path}</Words></>]]} />{choose}</Frame>
      <Section id="installed" title={t('project.installed')}><Programs /></Section>
      <Section id="doctor" title={t('doctor.title')}>
        <Words quiet>{t('doctor.explain')}</Words>
        <Button id="run-doctor" primary starts="project.doctor" onPress={session.runDoctor}>{t('doctor.run')}</Button>
        {doctor && <DoctorResult doctor={doctor} />}
      </Section>
    </>
  );
}
