import { connectionOf } from '../../core/connection.mjs';
import { setupOf } from '../../core/setup.mjs';
import { Badge, Button, Code, Facts, Frame, Heading, Link, List, Message, Panel, Panels, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const TONE = { connected: 'success', 'not-connected': 'warning', unchecked: 'neutral' };

/** The guides carry both languages themselves. */
const useSay = () => { const { state } = useInterface(); return (text) => text[state.settings.language]; };

/** Commands to copy, with the place to type them said once for those that follow each other. */
function Commands({ commands }) {
  const { t } = useInterface();
  const place = ({ where, os }) => `${t(`connect.where.${where}`)}${os === 'windows' ? ` ${t('connect.not-tried')}` : ''}`;
  return commands.map((one, i) => (
    <Stack key={one.run} space="close" data={{ command: one.where }}>
      {(i === 0 || place(commands[i - 1]) !== place(one)) && <Words quiet>{place(one)}</Words>}
      <Code framed>{one.run}</Code>
    </Stack>
  ));
}

/** A titled list of items: sentences, then the commands or names to copy, which are never translated. */
function Part({ part, items, level }) {
  const { t } = useInterface();
  const say = useSay();
  if (items.length === 0) return null;
  const content = ({ texts, code, commands }) => <>{texts.map((text) => <Words key={text.en}>{say(text)}</Words>)}{code.map((line) => <Code key={line} framed>{line}</Code>)}<Commands commands={commands} /></>;
  return (
    <Stack space="tight" data={{ part }}>
      <Heading level={level}>{t(`connect.part.${part}`)}</Heading>
      <List kind={part === 'steps' ? 'numbers' : 'bullets'} items={items.map((item, i) => ({ key: i, content: content(item) }))} />
    </Stack>
  );
}

function GuideBody({ guide }) {
  const { t, session } = useInterface();
  const link = ({ id, title, read }) => ({
    key: id,
    content: (
      <>
        <Button id={`link-${guide.id}-${id}`} meaning={{ language: 'en' }} onPress={() => session.openGuidePage(id)}>{title}</Button>
        <Words quiet>{t('connect.link.read', { date: read })}</Words>
      </>
    ),
  });
  return (
    <Stack id={`guide-${guide.id}`}>
      {guide.sections.map((section) => <Part key={section.part} {...section} level={4} />)}
      {guide.links.length > 0 && <Stack space="tight"><Heading level={4}>{t('connect.links')}</Heading><List items={guide.links.map(link)} /></Stack>}
    </Stack>
  );
}

/** What the project's configuration has for this platform. It is what somebody wrote, and proves no connection. */
function Written({ guide, name }) {
  const { t, session, state: { draft, unsaved } } = useInterface();
  const setup = setupOf(guide, draft);
  if (!setup) return null;
  const { written, missing, credential } = setup;
  const nameOf = (field) => t(`config.${field.replace(/\.store$/, '')}`);
  const complete = async () => { await session.show('config'); session.moveTo(missing[0] ?? written[0].field); };
  const pairs = [
    ...written.map(({ field, value }) => [nameOf(field), value]),
    ...(credential ? [[nameOf(credential.field), t('connect.credential', { store: t(`config.store.${credential.store}`), name: credential.name })]] : []),
    ...(missing.length > 0 ? [[t('connect.missing'), missing.map(nameOf).join(', ')]] : []),
  ];
  return (
    <Frame well data={{ setup: guide, missing: String(missing.length) }}>
      <Words label>{t(unsaved ? 'connect.written.unsaved' : 'connect.written')}</Words>
      <Facts pairs={pairs} />
      <Link id={`complete-${guide}`} name={t('connect.complete.name', { name })} onPress={complete}>{t('connect.complete')}</Link>
    </Frame>
  );
}

function PlatformCard({ guide }) {
  const { t, session, state } = useInterface();
  const say = useSay();
  const open = state.openGuide === guide.id;
  const { state: connection, why } = connectionOf(guide.id, state);
  const name = say(guide.name);
  const verb = open ? 'connect.hide' : 'connect.show';
  return (
    <Frame role="article" labelledBy={`platform-${guide.id}`} data={{ platform: guide.id, connection }}>
      <Heading level={3} id={`platform-${guide.id}`}>{name}</Heading>
      <Badge tone={TONE[connection]}>{t(`connect.state.${connection}`)}</Badge>
      <Words quiet>{t(`connect.why.${why}`)}</Words>
      <Words>{say(guide.summary)}</Words>
      <Written guide={guide.id} name={name} />
      <Button id={`toggle-${guide.id}`} expanded={open} name={t(`${verb}.name`, { name })} meaning={{ controls: open ? `guide-${guide.id}` : undefined }}
        onPress={() => session.toggleGuide(guide.id)}>{t(verb)}</Button>
      {open && <GuideBody guide={guide} />}
    </Frame>
  );
}

export default function ConnectScreen() {
  const { t, state: { guides } } = useInterface();
  const say = useSay();
  if (!guides) return <Message tone="warning">{t('connect.unreadable')}</Message>;
  if (guides.newer) return <Message tone="info">{t('connect.newer')}</Message>;
  const missing = ({ id, name, reason }) => ({ key: id, data: { unavailable: id }, content: <><Words strong>{say(name)}</Words><Words>{say(reason)}</Words></> });
  return (
    <>
      {guides.fixture && <Message tone="info">{t('connect.fixture')}</Message>}
      <Panels>
        <Panel as="main"><Section bare id="platforms" title={t('connect.platforms')}>{guides.guides.map((guide) => <PlatformCard key={guide.id} guide={guide} />)}</Section></Panel>
        <Panel as="side">
          <Section id="costs" title={t('connect.costs')}><Words>{say(guides.common.costs)}</Words></Section>
          <Section id="unavailable" title={t('connect.unavailable')}><List kind="lines" items={guides.unavailable.map(missing)} /></Section>
        </Panel>
      </Panels>
      <Section id="before" title={t('connect.before')}>{guides.common.sections.map((section) => <Part key={section.part} {...section} level={3} />)}</Section>
      <Words quiet>{t('connect.checkedOn', { date: guides.checkedOn })}</Words>
    </>
  );
}
