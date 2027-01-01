import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { elsewhereCommands, installCommands, updateCommands, updatedMarketplaces } from '../../core/plugin-list.mjs';
import { canRun, commandOf, refreshSteps, stepsOf, updateAllSteps } from '../../core/plugin-actions.mjs';
import { isWorking } from '../../core/session.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Disclosure, Frame, Heading, List, Message, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const TONE = { on: 'success', off: 'neutral', elsewhere: 'neutral', unknown: 'unmeasured' };
const LIST = 'claude plugin list';

/** What to do, and the command that does it. The app runs one only from its button, and after a yes. */
function Command({ say, run, children }) {
  return <Stack space="tight">{say && <Words quiet>{say}</Words>}<Code framed>{run}</Code>{children}</Stack>;
}

/** The button of a step that the app can run, or nothing. */
function Run({ plugin, step, id, primary }) {
  const { t, session, state } = useInterface();
  if (!canRun(step, plugin, state.plugins.inProject)) return null;
  return <Row><Button id={id} primary={primary} starts="plugins.run" onPress={() => session.runPlugin(step)}>{t(`plugins.act.${step.act}`)}</Button></Row>;
}

function LookAgain() {
  const { t, session } = useInterface();
  return <Button id="look-for-plugins" starts="plugins.look" onPress={session.lookForPlugins}>{t('plugins.look')}</Button>;
}

/** On or off, the version, and where it comes from: the same for every plugin. */
function Known({ plugin: { state, version, origin, marketplace, broken, alike } }) {
  const { t } = useInterface();
  // One that is built into Claude Code has no version of its own: nothing is missing.
  const plain = origin === 'builtin';
  return (
    <>
      <Row><Badge tone={TONE[state]}>{t(`plugins.state.${state}`)}</Badge>{!plain && <Words>{version ? t('plugins.version', { version }) : t('plugins.version.unknown')}</Words>}</Row>
      <Words quiet>{t(`plugins.from.${origin}`, { marketplace })}</Words>
      {alike && <Message tone="warning">{t('plugins.alike')}</Message>}
      {broken && <Message tone="warning">{t('plugins.broken')}</Message>}
    </>
  );
}

function Commands({ plugin, id }) {
  const { t } = useInterface();
  const { turn, update, remove } = stepsOf(plugin);
  if (!remove) return null;
  const line = (step, say) => (
    <Command say={say} run={commandOf(step)}><Run plugin={plugin} step={step} id={`${id}-${step.act}`} /></Command>
  );
  return (
    <Disclosure id={id} title={t('plugins.commands', { name: plugin.name })}>
      <Stack>
        {turn && line(turn, t(plugin.state === 'on' ? 'plugins.turn.off' : 'plugins.turn.on'))}
        {[PRODUCT.plugin, FORMER.plugin].includes(plugin.name) && <Words>{t('plugins.turn.core')}</Words>}
        {update && line(update, t('plugins.update'))}
        {(plugin.state === 'elsewhere' || plugin.foreign) && <Words quiet>{t('plugins.in-that-folder')}</Words>}
        {line(remove, t('plugins.remove'))}
      </Stack>
    </Disclosure>
  );
}

/** Installed only for another folder: what installs it for this one, in sight and not behind a title. */
function InstallHere({ plugin, index }) {
  const { t, state } = useInterface();
  const { install } = stepsOf(plugin);
  if (!install) return null;
  return (
    <Stack space="tight">
      <Words>{t('plugins.install.elsewhere')}</Words>
      <Command run={commandOf(install)}><Run plugin={plugin} step={install} id={`plugin-install-${index}`} /></Command>
      {!state.plugins.inProject && <Words quiet>{t('plugins.install.no-project')}</Words>}
    </Stack>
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
      {!former && (newer ? <Message tone="info">{t('plugins.newer.known', { version: newer })}</Message> : <Words quiet>{t('plugins.newer.unknown')}</Words>)}
      <InstallHere plugin={plugin} index={index} />
      <Commands plugin={plugin} id={`plugin-commands-${index}`} />
    </Frame>
  );
}

/** Never a title without a step under it: what to run here, what in another folder, what for a folder, and the automatic update. */
function Newer({ plugins }) {
  const { t, session, state } = useInterface();
  const commands = updateCommands(plugins);
  const elsewhere = elsewhereCommands(plugins);
  const marketplaces = updatedMarketplaces(plugins);
  const refresh = refreshSteps(plugins);
  const all = updateAllSteps(plugins, state.plugins.inProject);
  return (
    <Section id="plugins-newer" title={t('plugins.newer')}>
      {commands.length > 0 && <><Words>{t('plugins.newer.explain')}</Words>{commands.map((run) => <Code key={run} framed>{run}</Code>)}</>}
      {(refresh.length > 0 || all.length > 0) && (
        <Row>
          {refresh.map((step) => <Button key={step.id} id={`plugins-refresh-${step.id}`} starts="plugins.run" onPress={() => session.runPlugin(step)}>{t('plugins.act.refresh', { marketplace: step.id })}</Button>)}
          {all.length > 0 && <Button id="plugins-update-all" starts="plugins.run" onPress={() => session.runPlugin({ act: 'update-all' })}>{t('plugins.act.update-all')}</Button>}
        </Row>
      )}
      {elsewhere.length > 0 && <><Words>{t('plugins.newer.elsewhere')}</Words>{elsewhere.map((run) => <Code key={run} framed>{run}</Code>)}</>}
      {plugins.some(({ origin }) => origin === 'folder') && <><Words quiet>{t('plugins.newer.folder')}</Words><Code framed>git pull</Code></>}
      {plugins.every(({ former }) => former) && <Words>{t('plugins.newer.former')}</Words>}
      {marketplaces.map((marketplace) => (
        <Stack key={marketplace} space="tight">
          <Words>{t('plugins.auto', { marketplace })}</Words>
          <Code framed>/plugin</Code>
          <Words quiet>{t('plugins.auto.steps', { marketplace })}</Words>
        </Stack>
      ))}
    </Section>
  );
}

/** Those with the earlier name, last: they are replaced, and this is how to take them away. */
function Former({ plugins, current }) {
  const { t } = useInterface();
  if (plugins.length === 0) return null;
  const unprotected = plugins.some(({ state }) => state === 'on') && !current.some(({ state }) => state === 'on');
  return (
    <Section id="plugins-old" title={t('plugins.old', { count: plugins.length })}>
      <Words>{t('plugins.old.explain')}</Words>
      {unprotected && <Message tone="warning">{t('plugins.old.first')}</Message>}
      {plugins.map((plugin, i) => (
        <Stack key={`${plugin.name}@${plugin.marketplace}`} space="tight">
          <Words strong>{plugin.name}</Words>
          <Known plugin={plugin} />
          {(plugin.state === 'elsewhere' || plugin.foreign) && <Words quiet>{t('plugins.in-that-folder')}</Words>}
          <Command run={commandOf(stepsOf(plugin).remove)}><Run plugin={plugin} step={stepsOf(plugin).remove} id={`plugin-old-remove-${i}`} /></Command>
        </Stack>
      ))}
    </Section>
  );
}

/** What the last command did, as it said it. */
function Result({ run }) {
  const { t } = useInterface();
  if (!run) return null;
  const { results, notRun } = run;
  const words = ({ code, reason }) => {
    if (code === 0) return t('plugins.result.ok');
    if (reason === 'timeout') return t('plugins.result.late');
    return code === null ? t('plugins.result.not-run') : t('plugins.result.failed', { code });
  };
  return (
    <Section id="plugins-result" focusable title={t('plugins.result')}>
      {results.map((result) => (
        <Stack key={result.command} space="tight">
          <Code framed>{result.command}</Code>
          <Message tone={result.code === 0 ? 'success' : 'danger'}>{words(result)}</Message>
          {result.output && <Code>{result.output}</Code>}
        </Stack>
      ))}
      {notRun.length > 0 && <Stack space="tight"><Words>{t('plugins.result.not-run-rest')}</Words>{notRun.map((command) => <Code key={command} framed>{command}</Code>)}</Stack>}
      <Words>{t('plugins.result.restart')}</Words>
    </Section>
  );
}

function OurSection({ plugins }) {
  const { t } = useInterface();
  const current = plugins.filter(({ former }) => !former);
  const card = (plugin, i) => <Ours key={`${plugin.name}@${plugin.marketplace}`} plugin={plugin} index={i} />;
  return (
    <>
      {current.length > 0 && <Section bare id="plugins-ours" title={PRODUCT.name}>{current.map(card)}</Section>}
      {current.length === 0 && (
        <Section id="plugins-ours" title={PRODUCT.name}>
          <Words>{t('plugins.ours.none')}</Words>
          <Words quiet>{t('plugins.ours.none.how')}</Words>
          {installCommands().map((run) => <Code key={run} framed>{run}</Code>)}
        </Section>
      )}
      {plugins.length > 0 && <Newer plugins={plugins} />}
    </>
  );
}

function OtherSection({ plugins }) {
  const { t } = useInterface();
  const line = (plugin, i) => ({ key: i, data: { other: plugin.name, state: plugin.state }, content: <><Words strong>{plugin.name}</Words><Known plugin={plugin} />{plugin.origin !== 'builtin' && <Words quiet>{t('plugins.newer.unknown')}</Words>}</> });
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
  const { plugins: found, pluginRun } = state;
  if (!found) return isWorking(state, 'plugins.look') ? <Words quiet>{t('plugins.looking')}</Words> : <LookAgain />;
  // What was run stays in sight also when the list that followed it did not come.
  if (found.state !== 'read') return <><Result run={pluginRun} /><Unknown found={found} /></>;
  return (
    <>
      {found.unreadable > 0 && <Message tone="warning">{t('plugins.unreadable', { count: found.unreadable })}</Message>}
      <Panels>
        <Panel as="main">
          <Result run={pluginRun} />
          <OurSection plugins={found.plugins.filter(({ ours }) => ours)} />
          <OtherSection plugins={found.plugins.filter(({ ours }) => !ours)} />
          <Former plugins={found.plugins.filter(({ ours, former }) => ours && former)} current={found.plugins.filter(({ ours, former }) => ours && !former)} />
        </Panel>
        <Panel as="side"><About found={found} /></Panel>
      </Panels>
    </>
  );
}
