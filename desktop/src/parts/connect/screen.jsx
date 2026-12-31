import { useState } from 'react';
import { checkOf, connectionOf, whyShown } from '../../core/connection.mjs';
import { FIRST } from '../../core/guides.mjs';
import { writtenFor } from '../../core/delivery-form.mjs';
import { mayBeRepeated, titleOf } from '../../core/form-places.mjs';
import { dayOf, when } from '../../core/when.mjs';
import { Badge, Button, Code, Facts, Frame, Heading, Link, List, Message, Panel, Panels, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { useConfigField } from '../../ui/config-link.jsx';
import { LinkedCard } from './linked-card.jsx';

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

/** A page that stands behind a sentence. Its title is the one the page has, so it is not translated. */
function Source({ id, page }) {
  const { t, session } = useInterface();
  return <Link id={id} name={t('connect.source.name', { title: page.title })} onPress={() => session.openGuidePage(page.id)}>{page.title}</Link>;
}

/** A titled list of items: sentences, then the commands or names to copy, which are never translated, and the pages that say so. */
function Part({ part, items, level, owner }) {
  const { t } = useInterface();
  const say = useSay();
  if (items.length === 0) return null;
  const content = ({ texts, label, code, commands, links }, i) => (
    <>
      {label && <Words label>{label}</Words>}
      {texts.map((text) => <Words key={text.en}>{say(text)}</Words>)}
      {code.map((line) => <Code key={line} framed>{line}</Code>)}
      <Commands commands={commands} />
      {links.map((id) => <Source key={id} id={`source-${owner.id}-${part}-${i}-${id}`} page={owner.links.find((page) => page.id === id)} />)}
    </>
  );
  return (
    <Stack space="tight" data={{ part }}>
      <Heading level={level}>{t(`connect.part.${part}`)}</Heading>
      <List kind={part === 'steps' ? 'numbers' : 'bullets'} items={items.map((item, i) => ({ key: i, content: content(item, i) }))} />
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
      {guide.sections.map((section) => <Part key={section.part} {...section} level={4} owner={guide} />)}
      {guide.links.length > 0 && <Stack space="tight"><Heading level={4}>{t('connect.links')}</Heading><List items={guide.links.map(link)} /></Stack>}
    </Stack>
  );
}

/** What the project's configuration has for this platform. It is what somebody wrote, and proves no connection. */
function Written({ guide, name }) {
  const { t, state: { form, delivery } } = useInterface();
  const toField = useConfigField();
  // What was read before the folder went away is no fact any more.
  if (delivery?.state === 'gone') return null;
  const setup = writtenFor(guide, form?.draft);
  if (!setup) return form?.draft && guide !== FIRST ? <Words quiet>{t('connect.not-named')}</Words> : null;
  const { written, missing } = setup;
  const nameOf = (field) => titleOf(t, field);
  const pairs = [
    ...written.map(({ field, value }) => [nameOf(field), mayBeRepeated(field, value) ? value : t('connect.not-repeated')]),
    ...(missing.length > 0 ? [[t('connect.missing'), missing.map(nameOf).join(', ')]] : []),
  ];
  return (
    <Frame well data={{ setup: guide, missing: String(missing.length) }}>
      <Words label>{t(form.unsaved ? 'connect.written.unsaved' : 'connect.written')}</Words>
      <Facts pairs={pairs} />
      <Link id={`complete-${guide}`} name={t('connect.complete.name', { name })} onPress={() => toField(missing[0] ?? written[0].field)}>{t('connect.complete')}</Link>
    </Frame>
  );
}

/** The check that the app can make for a guide. It uses the network, so it starts only here, and shows the command first. */
function Check({ guide, name, checkedAt }) {
  const { t, session, state: { settings: { language }, project } } = useInterface();
  const [asked, setAsked] = useState(false);
  const command = checkOf(guide);
  if (!command || !project) return null;
  const check = async () => { setAsked(true); await session.checkConnection(guide.id); setAsked(false); };
  const time = checkedAt && when(checkedAt, language);
  return (
    <Frame well data={{ check: guide.id }}>
      <Words quiet>{t('connect.check.explain')}</Words>
      <Code framed>{command}</Code>
      <Button id={`check-${guide.id}`} name={t('connect.check.name', { name })} starts={asked ? 'connections.check' : undefined} onPress={check}>{t('connect.check')}</Button>
      {time && <Words quiet>{t('connect.checked.at', { time })}</Words>}
    </Frame>
  );
}

function PlatformCard({ guide }) {
  const { t, session, state, parts } = useInterface();
  const say = useSay();
  const open = state.openGuide === guide.id;
  const name = say(guide.name);
  const verb = open ? 'connect.hide' : 'connect.show';
  const toggle = (
    <Button id={`toggle-${guide.id}`} expanded={open} name={t(`${verb}.name`, { name })} meaning={{ controls: open ? `guide-${guide.id}` : undefined }}
      onPress={() => session.toggleGuide(guide.id)}>{t(verb)}</Button>
  );
  const body = open && <GuideBody guide={guide} />;
  // A platform with a page of its own is connected there, and its card says how that went.
  const setup = state.delivery?.state !== 'gone' && writtenFor(guide.id, state.form?.draft);
  const pending = setup && (state.form.unsaved || setup.missing.length > 0) ? <Written guide={guide.id} name={name} /> : null;
  if (state.project && parts.some(({ id, from, screen }) => id === guide.id && from === 'connect' && screen)) return <LinkedCard id={guide.id} name={name} summary={say(guide.summary)} toggle={toggle} written={pending}>{body}</LinkedCard>;
  const { state: connection, why, checkedAt } = connectionOf(guide.id, state);
  return (
    <Frame role="article" labelledBy={`platform-${guide.id}`} data={{ platform: guide.id, connection }}>
      <Heading level={3} id={`platform-${guide.id}`}>{name}</Heading>
      <Badge tone={TONE[connection]}>{t(`connect.state.${connection}`)}</Badge>
      <Words quiet>{t(`connect.why.${whyShown(guide.id, why, parts, state.project)}`)}</Words>
      <Words>{say(guide.summary)}</Words>
      <Check guide={guide} name={name} checkedAt={checkedAt} />
      <Written guide={guide.id} name={name} />
      {toggle}
      {body}
    </Frame>
  );
}

export default function ConnectScreen() {
  const { t, state: { guides, delivery, settings: { language } } } = useInterface();
  const say = useSay();
  if (!guides) return <Message tone="warning">{t('connect.unreadable')}</Message>;
  if (guides.newer) return <Message tone="info">{t('connect.newer')}</Message>;
  const missing = ({ id, name, reason }) => ({ key: id, data: { unavailable: id }, content: <><Words strong>{say(name)}</Words><Words>{say(reason)}</Words></> });
  return (
    <>
      {delivery?.state === 'gone' && <Message tone="warning">{t('delivery.gone')}</Message>}
      {guides.fixture && <Message tone="info">{t('connect.fixture')}</Message>}
      <Panels>
        <Panel as="main"><Section bare id="platforms" title={t('connect.platforms')}>{guides.guides.map((guide) => <PlatformCard key={guide.id} guide={guide} />)}</Section></Panel>
        <Panel as="side">
          <Section id="costs" title={t('connect.costs')}><Words>{say(guides.common.costs)}</Words></Section>
          <Section id="unavailable" title={t('connect.unavailable')}><List kind="lines" items={guides.unavailable.map(missing)} /></Section>
        </Panel>
      </Panels>
      <Section id="before" title={t('connect.before')}>{guides.common.sections.map((section) => <Part key={section.part} {...section} level={3} owner={guides.common} />)}</Section>
      <Words quiet>{t('connect.checkedOn', { date: dayOf(guides.checkedOn, language) })}</Words>
    </>
  );
}
