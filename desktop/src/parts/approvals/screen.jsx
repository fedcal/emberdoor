import { hostOf, isEnforced } from '../../core/approvals.mjs';
import { repositoryAddress } from '../../core/config.mjs';
import { Badge, Button, Facts, Frame, Heading, List, Message, Row, Section, Table, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { ProjectFacts } from './project-facts.jsx';

/** The results the app has a word for. The names of environments, stages and tests are the team's, and shown as they are. */
const RESULT_TONE = { passed: 'success', failed: 'danger', missing: 'unmeasured' };
const hasWord = (result) => Object.hasOwn(RESULT_TONE, result);

/** Asks for a decision. The answer is given in a dialog of the system, never here. */
function Decisions({ item, names }) {
  const { t, session, state } = useInterface();
  const blocked = item.blockers.length > 0;
  const button = (decision, disabled) => (
    <Button primary={decision === 'approve'} disabled={disabled} name={t(`approvals.${decision}.name`, names)} meaning={{ data: { decision } }}
      onPress={() => session.askFor(item.id, decision)}>{t(`approvals.${decision}`)}</Button>
  );
  return (
    <>
      {blocked && <Message tone="warning">{t('approvals.blocked')}</Message>}
      <Row>{button('approve', blocked)}{button('reject', false)}</Row>
      <Words quiet>{t('approvals.identity', { person: state.person })}</Words>
    </>
  );
}

/** A platform holds the release: the decision is taken there, and this app only opens the page. */
function OnPlatform({ item, names, demo }) {
  const { t, session, state } = useInterface();
  const platform = item.enforcedBy;
  const host = hostOf(item.page);
  const repository = hostOf(repositoryAddress(state.draft));
  return (
    <>
      <Words>{t('approvals.onPlatform', { platform })}</Words>
      <Words quiet>{t(demo ? 'approvals.host.demo' : 'approvals.host', { host })}</Words>
      {!demo && repository !== '' && repository !== host && <Message tone="warning">{t('approvals.other-host', { host, repository })}</Message>}
      <Button primary name={t('approvals.openPlatform.name', { platform, ...names })} meaning={{ data: { openPlatform: 'true' } }}
        onPress={() => session.openPlatform(item.id)}>{t('approvals.openPlatform', { platform })}</Button>
    </>
  );
}

/** Never shows a decision as binding unless the cycle named the platform that enforces it. */
function Standing({ item }) {
  const { t } = useInterface();
  const enforced = isEnforced(item);
  const tone = !enforced ? 'neutral' : item.status === 'approved' ? 'success' : 'danger';
  return (
    <>
      {item.status !== 'waiting' && <Badge tone={tone}>{t(`approvals.${enforced ? 'status' : 'noted'}.${item.status}`, { person: item.decidedBy })}</Badge>}
      <Badge tone={enforced ? 'info' : 'warning'} data={{ enforced: String(enforced) }}>{enforced ? t('approvals.enforced', { platform: item.enforcedBy }) : t('approvals.not-enforced')}</Badge>
      {!enforced && <Words quiet>{t('approvals.not-enforced.explain')}</Words>}
    </>
  );
}

const DemoMark = () => { const { t } = useInterface(); return <Badge tone="demo" data={{ demo: 'true' }}>{t('approvals.demo.badge')}</Badge>; };

function Promotion({ item, demo }) {
  const { t } = useInterface();
  const names = { version: item.version, from: item.from, to: item.to };
  const Ask = isEnforced(item) ? OnPlatform : Decisions;
  const evidence = item.evidence.map((e) => ({ key: e.kind, content: <Row><Words>{e.kind}</Words><Badge tone={hasWord(e.result) ? RESULT_TONE[e.result] : 'warning'}>{hasWord(e.result) ? t(`evidence.${e.result}`) : e.result}</Badge></Row> }));
  return (
    <Frame role="article" labelledBy={`title-${item.id}`} data={{ promotion: item.id, status: item.status }}>
      <Heading level={3} id={`title-${item.id}`} focusable>{t('approvals.promotion', names)}</Heading>
      {demo && <DemoMark />}
      <Standing item={item} />
      <Facts pairs={[
        [t('approvals.tasks'), item.tasks.join(', ')], [t('approvals.requestedBy'), item.requestedBy],
        [t('approvals.approvers'), item.approvers.join(', ')], [t('approvals.evidence'), <List items={evidence} />],
      ]} />
      {item.status === 'waiting' && <Ask item={item} names={names} demo={demo} />}
    </Frame>
  );
}

/** A delivery cycle, whatever it comes from. The invented one says so on every card. */
function Cycle({ cycle }) {
  const { t } = useInterface();
  const demo = cycle.source === 'demo';
  const cards = (items) => items.map((item) => <Promotion key={item.id} item={item} demo={demo} />);
  const waiting = cycle.promotions.filter((p) => p.status === 'waiting');
  const decided = cycle.promotions.filter((p) => p.status !== 'waiting');
  const rows = cycle.tasks.map((task) => ({ key: task.id, cells: [`${task.id} ${task.title}`, task.assignee, task.stage] }));
  return (
    <>
      <Section bare id="waiting" title={t('approvals.waiting')}>{waiting.length > 0 ? cards(waiting) : <Words>{t('approvals.none')}</Words>}</Section>
      {decided.length > 0 && <Section bare id="decided" title={t('approvals.decided')}>{cards(decided)}</Section>}
      <Section id="tasks" title={t('approvals.taskList')}>
        {demo && <DemoMark />}
        <Table labelledBy="tasks" columns={['task', 'assignee', 'stage'].map((k) => t(`approvals.${k}`))} rows={rows} />
      </Section>
    </>
  );
}

/** The project's own facts. The example is never beside them: it takes the whole page, and only when asked for. */
export default function ApprovalsScreen() {
  const { t, session, state: { cycle, example } } = useInterface();
  if (example) {
    return (
      <>
        <Heading level={2} id="example" focusable>{t('approvals.example')}</Heading>
        <Message tone="demo">{t('approvals.demo')}</Message>
        <Button id="close-example" onPress={session.closeExample}>{t('approvals.example.close')}</Button>
        <Cycle cycle={cycle} />
      </>
    );
  }
  return (
    <>
      <ProjectFacts />
      <Section id="example-offer" title={t('approvals.example')}>
        <Words>{t('approvals.example.explain')}</Words>
        <Button id="open-example" starts="cycle.read" onPress={session.openExample}>{t('approvals.example.open')}</Button>
      </Section>
    </>
  );
}
