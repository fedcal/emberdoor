/**
 * What more than one page shows of a project: that its releases are not read, how to see an example, and the way of a
 * release. Under a project only its own facts; the example has invented data and says so.
 */
import { canBeDecided, stepsOf } from '../core/release.mjs';
import { Button } from './controls.jsx';
import { CycleLine, FourAnswers } from './path.jsx';
import { useInterface } from './platform.mjs';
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

export function OpenProject() {
  const { t, session } = useInterface();
  return <Section id="no-project" title={t('project.none')}><Words>{t('project.none.explain')}</Words><Button id="choose" primary starts="project.choose" onPress={session.chooseProject}>{t('project.choose')}</Button></Section>;
}

/** The pages of the project on its platform. The first is the main thing to do. */
function PlatformPages({ delivery: { platform, pages } }) {
  const { t, session } = useInterface();
  if (pages.length === 0) return <Words quiet>{t('delivery.no-pages')}</Words>;
  const order = ['deployments', 'runs'].filter((id) => pages.some((page) => page.id === id));
  return <Row>{order.map((id, i) => <Button key={id} id={`open-${id}`} primary={i === 0} onPress={() => session.openDeliveryPage(id)}>{t(`delivery.page.${id}`, { platform })}</Button>)}</Row>;
}

/** A project can have both folders, the one it works with and another one. Who writes in the other sees why nothing changes. */
export function OtherFolder() {
  const { t, state: { delivery } } = useInterface();
  return delivery?.other ? <Message tone="warning">{t('delivery.second', { folder: delivery.folder, other: delivery.other })}</Message> : null;
}

/** What the app does not know of the releases, and where they are. `title` takes the place of the usual one. */
export function NotRead({ title, withLine = true }) {
  const { t, state: { delivery } } = useInterface();
  if (!delivery) return <Section id="not-read" title={t('app.working')} />;
  if (delivery.state !== 'found') {
    return <Section id="not-read" fill title={title ?? t('delivery.not-found')}><Message tone={delivery.state === 'absent' ? 'info' : 'warning'}>{t(`delivery.${delivery.state}`, { folder: delivery.folder })}</Message><OtherFolder /><Words>{t('delivery.meanwhile')}</Words></Section>;
  }
  const { platform, environments } = delivery;
  const steps = environments.map(({ id, name }) => ({ id, name, state: 'blind', say: t('delivery.version-not-read') }));
  return (
    <Section id="not-read" lead fill title={title ?? (platform ? t('delivery.on-platform', { platform }) : t('delivery.not-here'))} badge={<Badge tone="unmeasured">{t('delivery.unmeasured')}</Badge>}>
      {withLine && steps.length > 0 && <CycleLine steps={steps} label={t('delivery.environments')} />}
      <Words>{platform ? t('delivery.on-platform.explain', { platform }) : t('delivery.not-here.explain')}</Words>
      {platform && <PlatformPages delivery={delivery} />}
    </Section>
  );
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
