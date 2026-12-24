import { Environments, ExampleNote, ExampleOffer, Frame, Heading, isInTrouble, Link, NextStep, NoFacts, OpenProject, Panel, Panels, Reading, ReleaseWay, Section, Table } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { ExampleEnvironments, ProjectEnvironments } from './environments.jsx';

/** One release and how far it is. The decision has its own page, and the link leads to that release on it. */
function Release({ item }) {
  const { t, session } = useInterface();
  const { id, version, from, to } = item;
  const open = async () => { await session.show('approvals'); session.moveTo(`title-${id}`); };
  return (
    <Frame role="article" labelledBy={`way-${id}`} data={{ release: id }}>
      <Heading level={3} id={`way-${id}`}>{t('approvals.promotion', { version, from, to })}</Heading>
      <ReleaseWay item={item} />
      <Link id={`decide-${id}`} name={t('cycle.decide.name', { version, to })} onPress={open}>{t('cycle.decide')}</Link>
    </Frame>
  );
}

function ExampleCycle() {
  const { t, state: { cycle } } = useInterface();
  const rows = cycle.tasks.map((task) => ({ key: task.id, cells: [`${task.id} ${task.title}`, task.assignee, task.stage] }));
  return (
    <>
      <ExampleNote />
      <Section bare id="versions" title={t('cycle.versions')}>{cycle.promotions.map((item) => <Release key={item.id} item={item} />)}</Section>
      <Section bare focusable id="environments" title={t('cycle.environments')}><ExampleEnvironments /></Section>
      <Section id="tasks" title={t('cycle.tasks')}><Table labelledBy="tasks" columns={['task', 'assignee', 'stage'].map((k) => t(`cycle.${k}`))} rows={rows} /></Section>
    </>
  );
}

function ProjectCycle() {
  const { state: { delivery } } = useInterface();
  if (!delivery) return <Reading />;
  if (isInTrouble(delivery)) return <NoFacts />;
  return delivery.state === 'absent' ? <NextStep primary lead /> : <Environments primary lead />;
}

/** What the project's own file says, with what is not known said in its place. */
export default function CycleScreen() {
  const { t, state: { project, example, delivery } } = useInterface();
  if (example) return <ExampleCycle />;
  return (
    <>
      <Panels><Panel as="main">{project ? <ProjectCycle /> : <OpenProject />}</Panel><Panel as="side"><ExampleOffer /></Panel></Panels>
      {project && delivery?.state === 'found' && <Section bare focusable id="environments" title={t('cycle.environments')}><ProjectEnvironments /></Section>}
    </>
  );
}
