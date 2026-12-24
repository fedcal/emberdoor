import { hostOf } from '../../core/approvals.mjs';
import { APPROVALS, ROLES } from '../../core/delivery-file.mjs';
import { Badge, Button, Facts, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The app has a word for some; any other is the project's own, and is shown as it is. */
const wordFor = (t, kind, known, value) => (known.includes(value) ? t(`delivery.${kind}.${value}`) : value);

function Address({ environment: { id, name, url, opens, unusual } }) {
  const { t, session } = useInterface();
  if (url === '') return <Words>{t('delivery.address.none')}</Words>;
  return (
    <Row>
      <Words>{url}</Words>
      {unusual && <Badge tone="warning">{t('delivery.address.unusual')}</Badge>}
      {opens && <Button id={`open-${id}`} name={t('delivery.open.name', { name: `${name}, ${hostOf(url)}` })} onPress={() => session.openDeliveryPage(`environment.${id}`)}>{t('delivery.open')}</Button>}
    </Row>
  );
}

function Environments({ environments }) {
  const { t } = useInterface();
  const item = (environment) => ({
    key: environment.id, data: { environment: environment.id },
    content: (
      <Stack>
        <Words strong>{environment.name}</Words>
        <Facts pairs={[
          [t('delivery.role'), wordFor(t, 'role', ROLES, environment.role)],
          [t('delivery.approval'), environment.approval === null ? t('delivery.approval.none') : wordFor(t, 'approval', APPROVALS, environment.approval)],
          [t('delivery.address'), <Address environment={environment} />],
        ]} />
      </Stack>
    ),
  });
  return (
    <Section id="environments" title={t('delivery.environments')}>
      <Words quiet>{t('delivery.environments.explain')}</Words>
      {environments.length > 0 ? <List kind="lines" items={environments.map(item)} /> : <Words>{t('delivery.environments.none')}</Words>}
    </Section>
  );
}

/** What a person would look for here and does not find, each with the page that has it when there is one. */
function Missing({ platform, pages }) {
  const { t, session } = useInterface();
  const item = (id) => ({
    key: id, data: { missing: id },
    content: (
      <Row>
        <Words>{t(`delivery.missing.${id}`)}</Words>
        {pages.some((page) => page.id === id) && <Button id={`open-${id}`} onPress={() => session.openDeliveryPage(id)}>{t(`delivery.page.${id}`, { platform })}</Button>}
      </Row>
    ),
  });
  return (
    <Section id="missing" title={t('delivery.missing')}>
      <Words>{t('delivery.missing.explain')}</Words>
      <List kind="bullets" items={['runs', 'deployments', 'approvals'].map(item)} />
    </Section>
  );
}

/** The open project's own facts, and what is missing. Nothing here is invented. */
export function ProjectFacts() {
  const { t, session, state: { project, delivery } } = useInterface();
  if (!project) return <><Words>{t('error.no-project')}</Words><Button id="choose" primary onPress={session.chooseProject}>{t('project.choose')}</Button></>;
  if (!delivery) return <Words quiet>{t('app.working')}</Words>;
  return (
    <>
      {delivery.state === 'found' ? <Environments environments={delivery.environments} /> : <Message tone={delivery.state === 'absent' ? 'info' : 'warning'}>{t(`delivery.${delivery.state}`)}</Message>}
      <Missing platform={delivery.platform} pages={delivery.pages} />
    </>
  );
}
