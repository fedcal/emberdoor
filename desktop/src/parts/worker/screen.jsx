import { doingOf, keyOf } from '../../core/engine/handoffs.mjs';
import { nameOf, seen } from '../../core/engine/places.mjs';
import { plain } from '../../core/plain.mjs';
import { InTurns } from '../../ui/document.jsx';
import { departmentOf } from '../../ui/figures.jsx';
import { Badge, Button, Choice, Code, Disclosure, ExampleNote, Facts, Link, OpenProject, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Movement, Stage, TaskPlace, useIsThere, useSay } from '../../ui/room.jsx';
import { Line, PageState, Sign } from '../../ui/task-pieces.jsx';
import { deskOf } from './part.mjs';
import { tradeOf } from './trades.mjs';

/** The desk was told of a valid document. When that cannot be said any more, neither the words nor the figure say "delivered". */
const isDoubtful = (desk, read) => desk.state === 'delivered' && !desk.left && read?.file === desk.document && !(read.state === 'read' && read.paper?.state === 'read');
const doubted = (desk) => ({ ...desk, state: 'not-known', live: false, fresh: false, walk: null });

function Now({ desk, inDoubt }) {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  const { state, tone, more: fact } = useSay(false).say(desk);
  const more = inDoubt ? t('worker.now.doubt') : fact;
  const doing = doingOf(desk.tool);
  const calls = desk.state === 'asking' && !desk.left;
  const talk = (id, primary) => <Row><Button id={`worker-${id}`} primary={primary} onPress={() => session.show('talk')}>{t(`worker.${id}`)}</Button></Row>;
  return (
    <Section id="worker-now" title={t('worker.now')} calls={calls}>
      <Badge tone={tone}>{state}</Badge>
      {doing && <Words>{t(`worker.doing.${doing}`)}</Words>}
      <Words quiet={Boolean(doing)}>{more}</Words>
      {isThere('talk') && !desk.left && talk(calls ? 'answer' : 'talk', calls)}
    </Section>
  );
}

/** It has delivered nothing: whether it still can is what differs. */
function Awaited({ desk: { state, left, unsure, unread } }) {
  const { t } = useInterface();
  const isOver = left || ['ended', 'stopped'].includes(state);
  return <Section id="worker-will" title={t('worker.will')}><Words>{t(`worker.will.${isOver ? (unsure ? 'unsure' : unread ? 'unread' : 'over') : state === 'seated' ? 'nothing' : 'awaits'}`)}</Words></Section>;
}

function Delivered({ desk, paper }) {
  const { t, session } = useInterface();
  const { file, title: name, more, to } = paper;
  const title = name === '' ? t('handoffs.untitled') : more > 0 ? t('handoffs.title-more', { title: name, count: more }) : name;
  const open = () => { session.chooseHandoffs({ task: desk.taskId, file }); return session.show('handoffs'); };
  const taker = to.length > 0 ? to.map(nameOf).join(', ') : t('worker.not-known');
  const end = useIsThere()('handoffs') && <Button id="open-handoff" name={t('worker.delivered.open.name', { title })} onPress={open}>{t('worker.delivered.open')}</Button>;
  return (
    <Section id="worker-delivered" title={t('worker.delivered')}>
      <Line title={title} under={t('worker.delivered.to', { to: taker })} end={end} />
      <Facts pairs={[[t('worker.proof'), t('worker.proof.form')]]} />
    </Section>
  );
}

/** What it wrote is what its document names. Which files it read is recorded nowhere, but for the document it answers. */
function Traces({ paper }) {
  const { t } = useInterface();
  const unknown = <Sign sign="not-known">{t('worker.read-by.unknown')}</Sign>;
  const files = paper?.artifacts ?? [];
  return (
    <>
      <Section id="worker-wrote" title={t('worker.wrote')}>
        {files.length > 0 && <InTurns kind="bullets" items={files.map((file, i) => ({ key: i, content: <Code>{file}</Code> }))} />}
        {paper ? <Words quiet small>{t('worker.wrote.says')}</Words> : <Sign sign="not-known">{t('worker.wrote.unknown')}</Sign>}
      </Section>
      <Section id="worker-read" title={t('worker.read-by')}>
        {paper?.answers ? <Facts pairs={[[t('worker.read-by.answers'), <Code key="answers">{paper.answers}</Code>], [t('worker.read-by.others'), unknown]]} /> : unknown}
      </Section>
    </>
  );
}

/** A document that is no longer valid, or cannot be looked at now, is not called delivered: what became of it is said. */
function Lost({ read }) {
  const { t, session } = useInterface();
  const again = <Button id="read-worker" onPress={session.readWorker}>{t('worker.again')}</Button>;
  if (read.state !== 'read') return <PageState id="worker-not-read" kind="error" level={2} title={t('worker.not-read')} kept={t('handoffs.failed.kept')} actions={again}>{t(`handoffs.why.${read.reason}`)}</PageState>;
  return <Section id="worker-refused" title={t('worker.refused')} badge={<Badge tone="warning">{t(`handoffs.refused.${read.paper?.reason ?? 'gone'}`)}</Badge>}><Code>{read.file}</Code><Words>{t('handoffs.refused.explain')}</Words><Row>{again}</Row></Section>;
}

function Work({ desk, read }) {
  const { t } = useInterface();
  if (!desk.document) return <><Awaited desk={desk} /><Traces paper={null} /></>;
  if (read?.file !== desk.document) return <PageState id="worker-reading" kind="loading" level={2} title={t('worker.reading')} />;
  const paper = read.state === 'read' && read.paper?.state === 'read' ? read.paper : null;
  return <>{paper ? <Delivered desk={desk} paper={paper} /> : <Lost read={read} />}<Traces paper={paper} /></>;
}

function Trade({ desk: { agent, taskId, caller } }) {
  const { t, session } = useInterface();
  const trade = tradeOf(agent);
  const key = plain(keyOf(taskId));
  const openTask = () => { session.openTask(taskId); return session.show('task'); };
  const unknown = <Sign sign="not-known">{t('worker.not-known')}</Sign>;
  const task = useIsThere()('task') ? <Link id="worker-task" name={t('workspace.open-task', { key })} onPress={openTask}>{key}</Link> : key;
  return (
    <Section id="worker-trade" title={t('worker.trade')}>
      <Facts pairs={[[t('worker.department'), t(`workspace.room.${departmentOf(agent) ?? 'others'}`)], [t('worker.task'), task], ...(trade ? [[t('worker.does-not'), t(`worker.not.${trade}`)]] : [])]} />
      <Disclosure id="worker-details" title={t('worker.details')}>
        <Facts pairs={[[t('worker.real-name'), agent ? <Code key="name">{agent}</Code> : unknown], [t('worker.caller'), caller ? <Words meaning={{ language: 'en' }}>{plain(nameOf(caller))}</Words> : unknown]]} />
      </Disclosure>
    </Section>
  );
}

function Which({ desks, desk }) {
  const { t, session } = useInterface();
  const { nameIn } = useSay(false);
  const several = new Set(desks.map(({ taskId }) => taskId)).size > 1;
  if (desks.length < 2 && desk) return null;
  const textOf = ({ agent, taskId }) => (several ? t('worker.of-task', { name: nameIn(agent), key: plain(keyOf(taskId)) }) : nameIn(agent));
  return <Choice inSight={desks.length < 6} name="worker-desk" label={t('worker.which')} value={desk?.id ?? ''} options={desks.map((one) => ({ value: one.id, text: textOf(one) }))} onChange={session.openWorker} />;
}

function Ways() {
  const { t, session } = useInterface();
  const isThere = useIsThere();
  return <Row>{['workspace', 'handoffs'].filter(isThere).map((id) => <Link key={id} id={`from-worker-${id}`} onPress={() => session.show(id)}>{t(`worker.to.${id}`)}</Link>)}</Row>;
}

function One({ desk, read }) {
  const { t } = useInterface();
  const inDoubt = isDoubtful(desk, read);
  const shown = inDoubt ? doubted(desk) : desk;
  const hasFigure = departmentOf(desk.agent) !== null;
  return (
    <>
      <TaskPlace taskId={desk.taskId} />
      <Panels>
        <Panel as="main"><Now desk={shown} inDoubt={inDoubt} /><Work desk={desk} read={read} /></Panel>
        <Panel as="side">{hasFigure && <><Stage desk={shown} word={t('workspace.agent')} /><Movement /></>}<Trade desk={desk} /></Panel>
      </Panels>
    </>
  );
}

export default function WorkerScreen() {
  const { t, session, state } = useInterface();
  const isThere = useIsThere();
  const { project, example, workspace, worker } = state;
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  if (!workspace) return <PageState id="worker-desks" kind="loading" level={2} title={t('workspace.reading')} />;
  if (!workspace.desks) return <><PageState id="worker-failed" kind="error" level={2} title={t('workspace.failed')} actions={<Button id="read-desks" onPress={session.readWorkspace}>{t('workspace.again')}</Button>}>{t(`error.${workspace.error}`)}</PageState><Ways /></>;
  const desks = seen(workspace.desks, Date.now());
  const desk = deskOf(state);
  return (
    <>
      {desks.length > 0 && <Which desks={desks} desk={desk} />}
      {desk ? <One key={desk.id} desk={desk} read={worker.read} /> : <PageState id="worker-none" kind="empty" level={2} title={t('worker.none')} actions={isThere('departments') && <Button id="see-departments" onPress={() => session.show('departments')}>{t('worker.none.departments')}</Button>}>{t('worker.none.explain')}</PageState>}
      <Ways />
    </>
  );
}
