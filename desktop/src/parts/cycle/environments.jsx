import { hostOf } from '../../core/approvals.mjs';
import { APPROVALS, ROLES } from '../../core/delivery-file.mjs';
import { placesOf } from '../../core/release.mjs';
import { Button, Facts, Frame, Message, MoreEnvironments, OtherFolder, Place, RemoteFrom, Row, Tiles, useRemoteFacts, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The app has a word for some; any other is the project's own, and is shown as it is. */
const wordFor = (t, kind, known, value) => (known.includes(value) ? t(`delivery.${kind}.${value}`) : value);

function Address({ environment: { id, name, url, covered, opens, unusual } }) {
  const { t, session } = useInterface();
  if (url === '') return <Words>{t('delivery.address.none')}</Words>;
  return (
    <>
      <Row>
        <Words>{url}</Words>
        {opens && <Button id={`open-${id}`} name={t('delivery.open.name', { name: `${name}, ${hostOf(url)}` })} onPress={() => session.openDeliveryPage(`environment.${id}`)}>{t('delivery.open')}</Button>}
      </Row>
      {covered && <Message tone="warning">{t('delivery.address.covered')}</Message>}
      {unusual && <Message tone="warning">{t('delivery.address.unusual')}</Message>}
    </>
  );
}

/** The environments as the project's file has them. What each is for is said only when its name does not say it already. */
export function ProjectEnvironments() {
  const { t, state: { delivery } } = useInterface();
  const factsOf = useRemoteFacts();
  const { environments, total } = delivery;
  if (environments.length === 0) return <Frame><Words>{t('delivery.environments.none')}</Words></Frame>;
  const card = (environment, index) => {
    const { id, name, role, approval } = environment;
    const use = wordFor(t, 'role', ROLES, role);
    return (
      <Frame key={id} role="listitem" card data={{ environment: id }}>
        <Place name={name} index={index} count={total} />
        <Facts pairs={[
          ...factsOf(id),
          ...(use.toLowerCase() === name.toLowerCase() ? [] : [[t('delivery.role'), use]]),
          [t('delivery.approval'), approval === null ? t('delivery.approval.none') : wordFor(t, 'approval', APPROVALS, approval)],
          [t('delivery.address'), <Address environment={environment} />],
        ]} />
      </Frame>
    );
  };
  return <><Words quiet>{t('delivery.environments.explain', { folder: delivery.folder })}</Words><RemoteFrom /><OtherFolder /><MoreEnvironments /><Tiles role="list">{environments.map(card)}</Tiles></>;
}

export function ExampleEnvironments() {
  const { t, state: { cycle: { promotions } } } = useInterface();
  const places = placesOf(promotions);
  const card = (name, index) => {
    const here = promotions.filter(({ from }) => from === name).map(({ version }) => version);
    return <Frame key={name} role="listitem" card><Place name={name} index={index} count={places.length} /><Facts pairs={[[t('cycle.place.versions'), here.length > 0 ? here.join(', ') : t('cycle.place.none')]]} /></Frame>;
  };
  return <Tiles role="list">{places.map(card)}</Tiles>;
}
