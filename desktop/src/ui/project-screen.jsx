import { doctorSummary } from '../core/session.mjs';
import { Badge, Button, Code, Facts, Frame, Heading, List, Message, Row, Section, Stack, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';

const STATE_TONE = { found: 'success', absent: 'warning', unknown: 'neutral' };
const VERDICT_TONE = { passed: 'success', failed: 'danger', 'not-measured': 'warning', unreadable: 'warning', 'not-run': 'neutral' };
const CHECK_TONE = { ok: 'success', fail: 'danger', cnm: 'warning', note: 'info' };
const CARD = { flexGrow: 1, flexShrink: 1, flexBasis: 256, width: 'auto' };

function Program({ name, found, children }) {
  const { t } = useInterface();
  const off = name === 'emberdoor' && found.state === 'found' && !found.enabled;
  const help = found.state === 'found' ? off && t('project.emberdoor.disabled') : t(`project.${name}.${found.state}`);
  return (
    <Frame role="listitem" raised space="tight" style={CARD} data={{ program: name, state: found.state }}>
      <Heading level={3}>{t(`project.${name}`)}</Heading>
      <Row><Badge tone={STATE_TONE[found.state]}>{t(`project.state.${found.state}`)}</Badge>{found.version && <Words>{t('project.version', { version: found.version })}</Words>}</Row>
      {help && <Words quiet>{help}</Words>}
      {children}
    </Frame>
  );
}

function Programs() {
  const { t, session, state: { programs } } = useInterface();
  if (!programs) return <Words quiet>{t('project.looking')}</Words>;
  return (
    <>
      <Stack role="list" space="cards">
        <Program name="claude" found={programs.claude}>
          {programs.claude.state === 'found' && <Button id="start-claude" onPress={session.openClaude}>{t('project.claude.start')}</Button>}
        </Program>
        <Program name="emberdoor" found={programs.emberdoor} />
        <Program name="node" found={programs.node} />
      </Stack>
      <Button id="look-again" onPress={session.look}>{t('project.look')}</Button>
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
      <Message tone={VERDICT_TONE[doctor.verdict]}>{t(doctorSummary(doctor))}</Message>
      {doctor.checks.length > 0 && <><Words quiet>{t('doctor.english')}</Words><List kind="lines" items={doctor.checks.map(line)} /></>}
      {doctor.unparsed.length > 0 && <><Heading level={3}>{t('doctor.unparsed')}</Heading><Code>{doctor.unparsed.join('\n')}</Code></>}
    </Stack>
  );
}

export function ProjectScreen() {
  const { t, session, state: { project, doctor } } = useInterface();
  const choose = <Button id="choose" primary={!project} onPress={session.chooseProject}>{t(project ? 'project.change' : 'project.choose')}</Button>;
  if (!project) return <><Words>{t('project.none')}</Words>{choose}</>;
  return (
    <>
      <Facts pairs={[[t('project.folder'), <><Words strong>{project.name}</Words><Words quiet>{project.path}</Words></>]]} />
      {choose}
      <Section id="installed" title={t('project.installed')}><Programs /></Section>
      <Section id="doctor" title={t('doctor.title')}>
        <Words quiet>{t('doctor.explain')}</Words>
        <Button id="run-doctor" primary onPress={session.runDoctor}>{t('doctor.run')}</Button>
        {doctor && <DoctorResult doctor={doctor} />}
      </Section>
    </>
  );
}
