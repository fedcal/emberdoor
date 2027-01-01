import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { installCommands, switchCommands, updateCommands } from '../../core/plugin-list.mjs';
import { isWorking } from '../../core/session.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Disclosure, Frame, Heading, List, Loading, Message, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const TONE = { on: 'success', off: 'neutral', elsewhere: 'neutral', unknown: 'unmeasured' };
const LIST = 'claude plugin list';

/** What to do, and the command that does it. The app runs none of them. */
function Command({ say, run }) {
  return <Stack space="tight"><Words quiet>{say}</Words><Code framed>{run}</Code></Stack>;
}

function LookAgain() {
  const { t, session } = useInterface();
  return <Button id="look-for-plugins" starts="plugins.look" onPress={session.lookForPlugins}>{t('plugins.look')}</Button>;
}

/** On or off, the version, and where it comes from: the same for every plugin. */
function Known({ plugin: { state, version, origin, marketplace, broken, alike } }) {
  const { t } = useInterface();
  return (
    <>
      <Row><Badge tone={TONE[state]}>{t(`plugins.state.${state}`)}</Badge><Words>{version ? t('plugins.version', { version }) : t('plugins.version.unknown')}</Words></Row>
      <Words quiet>{t(`plugins.from.${origin}`, { marketplace })}</Words>
      {alike && <Message tone="warning">{t('plugins.alike')}</Message>}
      {broken && <Message tone="warning">{t('plugins.broken')}</Message>}
    </>
  );
}

function Commands({ plugin, id }) {
  const { t } = useInterface();
  const commands = switchCommands(plugin);
  if (!commands) return null;
  return (
    <Disclosure id={id} title={t('plugins.commands', { name: plugin.name })}>
      <Stack>
        {commands.turn && <Command say={t(plugin.state === 'on' ? 'plugins.turn.off' : 'plugins.turn.on')} run={commands.turn} />}
        {[PRODUCT.plugin, FORMER.plugin].includes(plugin.name) && <Words>{t('plugins.turn.core')}</Words>}
        <Command say={t('plugins.remove')} run={commands.remove} />
      </Stack>
    </Disclosure>
  );
}

function Ours({ plugin, index }) {
  const { t } = useInterface();
  const { name, state, former, newer } = plugin;
  return (
    <Frame role="article" labelledBy={`plugin-${index}`} data={{ plugin: name, state, newer: newer ?? 'unknown' }}>
      <Heading level={3} id={`plugin-${index}`}>{name}</Heading>
      <Known plugin={plugin} />
      {former && <Words quiet>{t('plugins.former')}</Words>}
      {newer ? <Message tone="info">{t('plugins.newer.known', { version: newer })}</Message> : <Words quiet>{t('plugins.newer.unknown')}</Words>}
      <Commands plugin={plugin} id={`plugin-commands-${index}`} />
    </Frame>
  );
}

function Newer({ plugins }) {
  const { t } = useInterface();
  const commands = updateCommands(plugins);
  return (
    <Section id="plugins-newer" title={t('plugins.newer')}>
      {commands.length > 0 && <><Words>{t('plugins.newer.explain')}</Words>{commands.map((run) => <Code key={run} framed>{run}</Code>)}</>}
      {plugins.some(({ origin }) => origin === 'folder') && <Words quiet>{t('plugins.newer.folder')}</Words>}
    </Section>
  );
}

function OurSection({ plugins }) {
  const { t } = useInterface();
  if (plugins.length > 0) return <><Section bare id="plugins-ours" title={PRODUCT.name}>{plugins.map((plugin, i) => <Ours key={`${plugin.name}@${plugin.marketplace}`} plugin={plugin} index={i} />)}</Section><Newer plugins={plugins} /></>;
  return (
    <Section id="plugins-ours" title={PRODUCT.name}>
      <Words>{t('plugins.ours.none')}</Words>
      <Words quiet>{t('plugins.ours.none.how')}</Words>
      {installCommands().map((run) => <Code key={run} framed>{run}</Code>)}
    </Section>
  );
}

function OtherSection({ plugins }) {
  const { t } = useInterface();
  const line = (plugin, i) => ({ key: i, data: { other: plugin.name, state: plugin.state }, content: <><Words strong>{plugin.name}</Words><Known plugin={plugin} /><Words quiet>{t('plugins.newer.unknown')}</Words></> });
  return (
    <Section id="plugins-others" title={t('plugins.others', { count: plugins.length })}>
      {plugins.length > 0 ? <List kind="lines" items={plugins.map(line)} /> : <Words>{t('plugins.others.none')}</Words>}
    </Section>
  );
}

function About({ found: { at, claude, inProject } }) {
  const { t, state: { settings: { language } } } = useInterface();
  return (
    <Section id="plugins-how" title={t('plugins.how')}>
      <Words>{t(inProject ? 'plugins.how.project' : 'plugins.how.home')}</Words>
      <Words>{t('plugins.how.running')}</Words>
      <Words>{t('plugins.how.folder')}</Words>
      <Command say={t('plugins.how.change')} run="/plugin" />
      <Command say={t('plugins.how.asked')} run={`${LIST} --json`} />
      <Words quiet>{t('plugins.at', { time: when(at, language), version: claude })}</Words>
      <LookAgain />
    </Section>
  );
}

/** There is no list: why, and what the person can run to see it. Without Claude Code there is no command to run. */
function Unknown({ found: { reason, claude } }) {
  const { t } = useInterface();
  return (
    <Section id="plugins-unknown" title={t('plugins.unknown')} badge={<Badge tone="unmeasured" data={{ unknown: reason }}>{t('plugins.unknown')}</Badge>}>
      <Words>{t(`plugins.unknown.${reason}`)}{reason === 'timeout' && ` ${t('project.claude.late')}`}</Words>
      {claude && <Words quiet>{t('project.claude')}: {t('plugins.version', { version: claude })}</Words>}
      {reason !== 'no-claude' && <Command say={t('plugins.unknown.command')} run={LIST} />}
      {['refused', 'cannot-ask', 'odd'].includes(reason) && <Command say={t('plugins.unknown.update')} run="claude update" />}
      <LookAgain />
    </Section>
  );
}

export default function PluginsScreen() {
  const { t, state } = useInterface();
  const { plugins: found } = state;
  if (!found) return isWorking(state, 'plugins.look') ? <Loading title={t('plugins.looking')} shape="cards" /> : <LookAgain />;
  if (found.state !== 'read') return <Unknown found={found} />;
  return (
    <>
      {found.unreadable > 0 && <Message tone="warning">{t('plugins.unreadable', { count: found.unreadable })}</Message>}
      <Panels>
        <Panel as="main">
          <OurSection plugins={found.plugins.filter(({ ours }) => ours)} />
          <OtherSection plugins={found.plugins.filter(({ ours }) => !ours)} />
        </Panel>
        <Panel as="side"><About found={found} /></Panel>
      </Panels>
    </>
  );
}
