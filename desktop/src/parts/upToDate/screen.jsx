/** What is known of newer versions, of the app and of the plugins, with where to act on each. */
import { behindIn } from '../../core/plugin-list.mjs';
import { when } from '../../core/when.mjs';
import { Button, Heading, Link, Panel, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

function App() {
  const { t, session, state: { updates, settings: { language } } } = useInterface();
  const seeUpdates = async () => { await session.show('about'); session.moveTo('updates'); };
  const { phase, reason, asOf } = updates ?? {};
  // The number of a newer version is said with Updates, on the About page, and not here.
  const newer = ['available', 'downloading', 'ready', 'downloaded', 'blocked'].includes(phase);
  const key = ['off', 'failed'].includes(phase) ? `updates.${phase}.${reason}` : `updates.phase.${phase}`;
  return (
    <>
      <Heading level={3}>{t('upToDate.app')}</Heading>
      <Words>{updates ? t(newer ? 'upToDate.app.newer' : key, { date: asOf && when(asOf, language) }) : t('upToDate.app.unknown')}</Words>
      <Link id="up-to-date-app" onPress={seeUpdates}>{t('upToDate.app.open')}</Link>
    </>
  );
}

/** What the list of the plugins proves, in one sentence. "Not known" is never said as "up to date". */
function said(found) {
  if (found.state !== 'read') return ['upToDate.plugins.failed'];
  if (!found.plugins.some(({ ours, former }) => ours && !former)) return ['upToDate.plugins.none'];
  const behind = behindIn(found.plugins);
  if (!behind) return ['upToDate.plugins.unknown'];
  return [behind.count === 1 ? 'upToDate.plugins.behind.one' : 'upToDate.plugins.behind', behind];
}

function Plugins() {
  const { t, session, state: { plugins: found } } = useInterface();
  const [key, values] = found ? said(found) : ['upToDate.plugins.unread'];
  const behind = values !== undefined;
  const seePlugins = async () => { await session.show('plugins'); session.moveTo('plugins-newer'); };
  return (
    <>
      <Heading level={3}>{t('upToDate.plugins')}</Heading>
      <Words>{t(key, values)}</Words>
      {!found && <Button id="up-to-date-look" starts="plugins.look" onPress={session.lookForPlugins}>{t('upToDate.plugins.look')}</Button>}
      {behind && <Row><Button id="up-to-date-update" primary onPress={seePlugins}>{t('upToDate.plugins.update')}</Button></Row>}
      {!behind && <Words quiet>{t('upToDate.plugins.how')}</Words>}
      {!behind && <Link id="up-to-date-plugins" onPress={() => session.show('plugins')}>{t('upToDate.plugins.open')}</Link>}
    </>
  );
}

export default function UpToDatePiece() {
  const { t } = useInterface();
  return (
    <Panel as="half">
      <Section fill id="up-to-date" title={t('upToDate.title')}><App /><Plugins /></Section>
    </Panel>
  );
}
