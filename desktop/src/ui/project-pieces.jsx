/**
 * What more than one page shows of a project: what to do next, where its releases go, how to see an example, and the way
 * of a release. Under a project only its own facts; the example has invented data and says so.
 */
import { titleOf } from '../core/form-places.mjs';
import { nextStep } from '../core/next-step.mjs';
import { canBeDecided, stepsOf } from '../core/release.mjs';
import { canBeAsked, heldIn, readingOf } from '../core/remote-view.mjs';
import { Button } from './controls.jsx';
import { CycleLine, FourAnswers } from './path.jsx';
import { useInterface } from './platform.mjs';
import { Loading } from './loading.jsx';
import { AskRemote, LatestRelease, ReadingNotes, RemoteAnswer, RemoteDecisions, SeeDecisions, useRemoteStep } from './remote-pieces.jsx';
import { Badge, Message, Row, Section } from './surfaces.jsx';
import { Heading, Words } from './text.jsx';

export function ExampleOffer() {
  const { t, session } = useInterface();
  return (
    <Section id="example-offer" title={t('cycle.example.offer')}>
      <Words>{t('cycle.example.explain')}</Words>
      <Button id="open-example" starts="cycle.read" onPress={session.openExample}>{t('cycle.example.open')}</Button>
    </Section>
  );
}

/** At the top of each page of the example: what it is, and how to leave it. */
export function ExampleNote() {
  const { t, session } = useInterface();
  return (
    <Message tone="demo" role="group" labelledBy="example"
      body={<><Heading level={2} id="example" focusable>{t('cycle.example')}</Heading><Words>{t('cycle.example.note')}</Words><Button id="close-example" onPress={session.closeExample}>{t('cycle.example.close')}</Button></>} />
  );
}

const FOLDER = 'M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.5h8.5A1.5 1.5 0 0 1 21 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z';
/** One of the two buttons that the work starts from: they have an icon, and the others of the page have none, so these stand out. */
export function OpenProject() {
  const { t, session } = useInterface();
  return <Section id="no-project" title={t('project.none')}><Words>{t('project.none.explain')}</Words><Button id="choose" primary icon={FOLDER} starts="project.choose" onPress={session.chooseProject}>{t('project.choose')}</Button></Section>;
}

/** The pages of the project on its platform. With `primary` the first is the main thing to do. */
function PlatformPages({ delivery: { platform, pages }, primary }) {
  const { t, session } = useInterface();
  if (pages.length === 0) return <Words quiet>{t('delivery.no-pages')}</Words>;
  const order = ['deployments', 'runs'].filter((id) => pages.some((page) => page.id === id));
  return <Row>{order.map((id, i) => <Button key={id} id={`open-${id}`} primary={primary && i === 0} onPress={() => session.openDeliveryPage(id)}>{t(`delivery.page.${id}`, { platform })}</Button>)}</Row>;
}

/** A project can have both folders, the one it works with and another one. Who writes in the other sees why nothing changes. */
export function OtherFolder() {
  const { t, state: { delivery } } = useInterface();
  return delivery?.other ? <Message tone="warning">{t('delivery.second', { folder: delivery.folder, other: delivery.other })}</Message> : null;
}

/** The one thing to connect or to write next, with the way there. What it says is written in the project or was checked. */
export function NextStep({ primary, lead }) {
  const { t, session, state } = useInterface();
  const next = nextStep(state);
  if (!next) return null;
  const { kind, guide, field, missing } = next;
  const [view, place] = { write: ['config'], unsaved: ['config'], name: ['config', 'group-forge'], complete: ['config', field], check: ['connect', `check-${guide?.id}`], again: ['connect', `check-${guide?.id}`], see: ['connect'] }[kind];
  const values = { name: guide?.name[state.settings.language], folder: state.delivery.folder, fields: missing.map((one) => titleOf(t, one)).join(', ') };
  const go = async () => {
    // The difference takes the place of the form, so it is closed first: what was typed stays.
    if (view === 'config' && place && state.form.review) session.closeReview();
    await session.show(view);
    if (place) session.moveTo(place);
  };
  return (
    <Section id="next-step" lead={lead} fill={lead} title={t(`next.title.${kind === 'see' ? 'see' : 'do'}`)}>
      <Words>{t(`next.${kind}`, values)}</Words>
      {kind === 'write' && <OtherFolder />}
      <Button id="go-next" primary={primary} onPress={go}>{t(`next.go.${kind}`, values)}</Button>
    </Section>
  );
}

const platformWords = (platform, name) => (platform ? `delivery.${name}` : `delivery.${name}.nowhere`);

/** Said wherever the environments are shown, when the file names more than the app draws. */
export function MoreEnvironments() {
  const { t, state: { delivery: { environments, total } } } = useInterface();
  return total > environments.length && <Message id="more-environments" tone="info">{t('delivery.environments.many', { total, count: environments.length })}</Message>;
}

/** Where the releases of the project go, as its file says: with what its platform answered, or in one sentence what is not known. */
export function Environments({ primary, lead }) {
  const { t, session, state } = useInterface();
  const { delivery } = state;
  const remote = readingOf(state);
  const stepFor = useRemoteStep();
  const read = remote?.state === 'read';
  // Until it was read, reading is the main thing to do here. Where the app cannot ask, the pages of the platform are.
  const toAsk = !read && Boolean(session.askRemote) && canBeAsked(delivery);
  const { platform, environments, total } = delivery;
  const steps = environments.map(({ id, name }) => ({ id, name, state: 'blind', say: t('delivery.version-not-read'), ...stepFor(id) }));
  const [first, last] = [steps[0], steps.at(-1)];
  return (
    <Section id="way" lead={lead} fill title={steps.length > 1 && total === steps.length ? t('delivery.way', { first: first.name, last: last.name }) : t('delivery.environments')}>
      <ReadingNotes />
      {steps.length > 0 ? <CycleLine steps={steps} label={t('delivery.environments')} /> : <Words>{t('delivery.environments.none')}</Words>}
      <MoreEnvironments />
      {primary && <SeeDecisions />}
      <LatestRelease />
      {!read && <Words quiet small>{t(platformWords(platform, 'not-measured'), { platform })}</Words>}
      <RemoteAnswer />
      <AskRemote primary={primary && toAsk} />
      {platform && <PlatformPages delivery={delivery} primary={primary && !toAsk && heldIn(remote).mine.length === 0} />}
    </Section>
  );
}

/** Whether something is wrong with the file, which a person has to know before anything else. */
export const isInTrouble = (delivery) => !['found', 'absent'].includes(delivery.state);

/** Why there are no facts of the project. `title` takes the place of the usual one. */
export function NoFacts({ title }) {
  const { t, state: { delivery } } = useInterface();
  return <Section id="no-facts" fill title={title ?? t('delivery.not-found')}><Message tone={delivery.state === 'absent' ? 'info' : 'warning'}>{t(`delivery.${delivery.state}`, { folder: delivery.folder })}</Message><OtherFolder /><Words>{t('delivery.meanwhile')}</Words></Section>;
}

/** On the page of the decisions: the app does not know whether one waits, and where they are. */
export function DecisionsElsewhere() {
  const { t, session, state } = useInterface();
  const { delivery } = state;
  if (!delivery) return <Reading />;
  if (delivery.state !== 'found') return <NoFacts title={t('approvals.unknown')} />;
  const { platform } = delivery;
  if (readingOf(state)?.state === 'read') return <RemoteDecisions><PlatformPages delivery={delivery} /></RemoteDecisions>;
  const toAsk = Boolean(session.askRemote) && canBeAsked(delivery);
  return (
    <Section id="no-facts" lead fill title={t('approvals.unknown')} badge={<Badge tone="unmeasured">{t('delivery.unmeasured')}</Badge>}>
      <Words>{t(toAsk ? 'delivery.decisions.ask' : platformWords(platform, 'decisions'), { platform })}</Words>
      <RemoteAnswer />
      <AskRemote primary />
      {platform && <PlatformPages delivery={delivery} primary={!toAsk} />}
    </Section>
  );
}

/** While the files of the project, or what `title` says, are being read. */
export function Reading({ title }) {
  const { t } = useInterface();
  return <Loading title={title ?? t('app.reading')} shape="cards" />;
}

/** The line of one release, and the four answers under it. */
export function ReleaseWay({ item, answers }) {
  const { t } = useInterface();
  const { version, from, to, enforcedBy: platform, status } = item;
  const steps = stepsOf(item).map(({ id, place, state, say }) => ({ id, state, name: place ?? t(`cycle.step.${id}`), say: t(...say) }));
  const whose = status !== 'waiting' ? 'nobody' : !canBeDecided(item) ? 'team' : platform ? 'there' : 'you';
  return (
    <>
      <CycleLine steps={steps} label={t('cycle.line', { version })} />
      {answers && <FourAnswers now={t('cycle.now', { version, from })} whose={t(`cycle.whose.${whose}`, { platform })} nothing={t('cycle.nothing', { from, to })} back={t(status === 'waiting' ? 'cycle.back' : 'cycle.back.decided')} />}
    </>
  );
}
