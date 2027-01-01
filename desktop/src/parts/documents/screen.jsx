/** The documents of the project (E-18): what is missing, old or in order, and the way to read each of them. */
import { createContext, useContext, useEffect, useRef } from 'react';
import { plain, visible } from '../../core/plain.mjs';
import { isWorking } from '../../core/session.mjs';
import { stripOf } from '../../core/tasks/page.mjs';
import { when } from '../../core/when.mjs';
import { FileTitle, InTurns } from '../../ui/document.jsx';
import { Badge, Button, Code, Disclosure, ExampleNote, Message, OpenProject, Panel, Panels, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState, Progress, TaskStrip } from '../../ui/task-pieces.jsx';
import { entryOf, OpenDocument } from './reading.jsx';

/** The button of a document that has the keyboard, as `{ id, group, listing }`, or null. */
const Held = createContext({ current: null });

/**
 * A document that was looked at goes to another group, and its button there is a new one. When the old one had the keyboard,
 * it goes on to the new one, or to the title of the group where the row is folded. Who has moved elsewhere is left there.
 */
function useHeld(documents) {
  const { platform } = useInterface();
  const held = useRef(null);
  useEffect(() => {
    const { id, group, listing } = held.current ?? {};
    if (listing !== documents.listing) return;
    const now = entryOf(documents, id).group;
    if (now === group) return;
    held.current = null;
    // The second does nothing when the button is not there.
    platform.focus(now);
    platform.focus(`read-${id}`);
  }, [platform, documents]);
  return held;
}

/** One document, what is said of it, and the way to read it. `mark` stands beside the button. */
function Row({ one: { id, file, title }, mark, children }) {
  const { t, session, state: { documents } } = useInterface();
  const held = useContext(Held);
  const hold = () => { held.current = { id, group: entryOf(documents, id).group, listing: documents.listing }; };
  const letGo = () => { if (held.current?.id === id) held.current = null; };
  return (
    <Line title={<FileTitle>{title ?? visible(file.split('/').at(-1))}</FileTitle>} under={<Stack space="hair">{children && <Words quiet>{children}</Words>}<Code>{visible(file)}</Code></Stack>}
      end={<>{mark}<Button id={`read-${id}`} name={t('documents.open.name', { file: visible(file) })} onPress={() => session.openDocument(id)} onFocus={hold} onBlur={letGo}>{t('documents.open')}</Button></>} />
  );
}

const rowsOf = (all, draw) => all.map((one) => ({ key: one.id ?? one.file, content: draw(one) }));

/** A page that is not there has the words of a link that leads to it, which are not its title: its name is always under them. */
function MissingRow({ one: { file, words, from, others } }) {
  const { t } = useInterface();
  const title = from.title ?? visible(from.file);
  const why = others > 0 ? t('documents.missing.others', { title, count: others }) : t('documents.missing.why', { title });
  const name = <Code>{visible(file)}</Code>;
  return <Line title={<FileTitle>{words ?? name}</FileTitle>} under={words ? <Stack space="hair"><Words quiet>{why}</Words>{name}</Stack> : why} />;
}

/** While documents wait to be looked at, a group with nothing in it says only that nothing was found so far. */
const noneYet = (t, waiting, none) => t(waiting ? 'documents.none-so-far' : none);

function Missing({ missing, waiting }) {
  const { t } = useInterface();
  if (missing === null) return <Section id="documents-missing" title={t('documents.missing')} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}><Words>{t('documents.missing.unknown')}</Words></Section>;
  return (
    <Section id="documents-missing" focusable title={t('documents.missing')} badge={missing.length > 0 && <Badge tone="warning">{missing.length}</Badge>}>
      {missing.length === 0 ? <Words quiet>{noneYet(t, waiting, 'documents.missing.none')}</Words> : <InTurns kind="lines" items={rowsOf(missing, (one) => <MissingRow one={one} />)} />}
    </Section>
  );
}

function Old({ old, waiting }) {
  const { t, state: { settings: { language } } } = useInterface();
  const why = ({ because, date }) => t('documents.old.why', { file: visible(because.file), changed: when(because.date, language), own: when(date, language) });
  return (
    <Section id="documents-old" focusable title={t('documents.old')} badge={old.length > 0 && <Badge tone="warning">{old.length}</Badge>}>
      {old.length === 0 ? <Words quiet>{noneYet(t, waiting, 'documents.old.none')}</Words> : <InTurns kind="lines" items={rowsOf(old, (one) => <Row one={one} mark={<Badge tone="warning">{t('documents.old.word')}</Badge>}>{why(one)}</Row>)} />}
    </Section>
  );
}

/** The first page is seen and the others are folded: nothing has to be done about them. */
function Fine({ fine, waiting }) {
  const { t, state: { settings: { language } } } = useInterface();
  const rows = rowsOf(fine, (one) => <Row one={one}>{t('documents.fine.last', { author: visible(one.author), date: when(one.date, language) })}</Row>);
  const why = <Words quiet>{t('documents.fine.why')}</Words>;
  return (
    <Section id="documents-fine" focusable title={t('documents.fine')} badge={fine.length > 0 && <Badge tone="success">{fine.length}</Badge>}>
      {fine.length === 0 && <Words quiet>{noneYet(t, waiting, 'documents.fine.none')}</Words>}
      {fine.length > 0 && <InTurns kind="lines" items={rows.slice(0, 1)} />}
      {fine.length === 1 && why}
      {fine.length > 1 && <Disclosure id="documents-fine-rest" title={t('documents.fine.rest', { count: fine.length - 1 })}><Stack>{why}<InTurns kind="lines" items={rows.slice(1)} /></Stack></Disclosure>}
    </Section>
  );
}

/** Pages of which nothing is known stand at the top, folded. */
function Unknown({ unknown }) {
  const { t } = useInterface();
  if (unknown.length === 0) return null;
  return (
    <Section id="documents-unknown" focusable title={t('documents.unknown', { count: unknown.length })} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}>
      <Words quiet>{t('documents.unknown.explain')}</Words>
      <Disclosure id="documents-unknown-show" title={t('documents.unknown.show')}><InTurns kind="lines" items={rowsOf(unknown, (one) => <Row one={one}>{t(`documents.why.${one.why}`)}</Row>)} /></Disclosure>
    </Section>
  );
}

/** Pages that the app says nothing of: without the history all of them, and else those that it did not look at yet. */
function Untold({ id, title, pages }) {
  const { t } = useInterface();
  if (pages.length === 0) return null;
  return <Section id={id} focusable title={title} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}><InTurns kind="lines" items={rowsOf(pages, (one) => <Row one={one} />)} /></Section>;
}

function TaskOfNow({ task }) {
  const { t, session } = useInterface();
  const key = plain(task.key);
  const title = task.fields?.title?.read;
  return (
    <Section id="documents-task" title={t('documents.task')}>
      <Words>{title ? t('documents.task.is', { key, title: plain(title) }) : key}</Words>
      <Button id="back-to-task" onPress={() => session.show('task')}>{t('documents.task.back', { key })}</Button>
    </Section>
  );
}

function Side({ documents: { folders, count, more, links, at }, task }) {
  const { t, session, state: { project, settings: { language } } } = useInterface();
  return (
    <Panel as="side">
      <Section id="documents-where" title={t('documents.where')}>
        <InTurns items={folders.map(({ folder, count: here }) => ({ key: folder, content: <>{folder === '' ? <Words>{t('documents.where.top')}</Words> : <Code>{visible(folder)}</Code>}<Words quiet small>{t('documents.where.count', { count: here })}</Words></> }))} />
        {more > 0 && <Message tone="unmeasured">{t('documents.where.more', { count, more })}</Message>}
        {links.length > 0 && <Words quiet>{t('documents.where.links', { count: links.length })}</Words>}
        <Words quiet>{t('documents.where.at', { project: visible(project.name), time: when(at, language, 'hour') })}</Words>
        <Button id="load-documents" starts="documents.load" onPress={session.loadDocuments}>{t('documents.load-again')}</Button>
      </Section>
      {task && <TaskOfNow task={task} />}
    </Panel>
  );
}

/** How far the app is with looking at the documents, or that it stopped. */
function HowFar({ documents: { count, waiting, stopped } }) {
  const { t, session } = useInterface();
  if (waiting.length === 0) return null;
  if (stopped) return <PageState id="documents-stopped" kind="error" level={2} title={t('documents.stopped')} kept={t('documents.stopped.kept')} actions={<Button id="look-again" starts="documents.load" onPress={session.loadDocuments}>{t('documents.load-again')}</Button>}>{t('documents.stopped.explain')}</PageState>;
  return <Progress label={t('documents.looking')} value={count - waiting.length} max={count} say={t('documents.looking.say', { done: count - waiting.length, count })} />;
}

function All({ documents, task }) {
  const { t, session } = useInterface();
  const { history, missing, old, fine, unknown, waiting } = documents;
  const some = waiting.length > 0;
  const held = useHeld(documents);
  return (
    <Held.Provider value={held}><Panels>
      <Panel as="main">
        <HowFar documents={documents} />
        {!history && <PageState id="documents-history" kind="error" level={2} title={t('documents.history')} kept={t('documents.history.kept')} actions={<Button id="load-again" starts="documents.load" onPress={session.loadDocuments}>{t('documents.load-again')}</Button>}>{t('documents.history.explain')}</PageState>}
        {history && <Unknown unknown={unknown} />}
        {task && <Section id="documents-update" title={t('documents.update', { key: plain(task.key) })} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}><Words>{t('documents.update.unknown')}</Words></Section>}
        <Missing missing={missing} waiting={some} />
        {history && <><Old old={old} waiting={some} /><Fine fine={fine} waiting={some} /></>}
        {!history && <Untold id="documents-unknown" title={t('documents.others')} pages={unknown} />}
        <Untold id="documents-waiting" title={t('documents.waiting', { count: waiting.length })} pages={waiting} />
      </Panel>
      <Side documents={documents} task={task} />
    </Panels></Held.Provider>
  );
}

/** Nothing to list: they are being read, there is none, or the list could not be made. */
function NoList({ documents, loading }) {
  const { t, session } = useInterface();
  if (loading) return <PageState id="documents-loading" kind="loading" shape="lines" level={2} title={t('documents.loading')} />;
  const again = <Button id="load-documents" primary starts="documents.load" onPress={session.loadDocuments}>{t(documents ? 'documents.load-again' : 'documents.load')}</Button>;
  if (documents?.state === 'read') return <PageState id="documents-none" kind="empty" level={2} word={t('documents.none.word')} title={t('documents.none')} actions={again}>{t('documents.none.explain')}</PageState>;
  return <PageState id="documents-failed" kind="error" level={2} title={t('documents.failed')} actions={again}>{t(documents ? `documents.state.${documents.state}` : 'documents.failed.explain')}</PageState>;
}

/** Where the open task is, in the words of the page of the task. */
function Strip({ step }) {
  const { t } = useInterface();
  return <TaskStrip label={t('task.strip')} steps={stripOf(step).map(({ id, state }) => ({ id, state, name: t(`task.station.${id}`), say: t(`task.place.${state}`) }))} />;
}

function Page({ task }) {
  const { state } = useInterface();
  const { documents, documentPage } = state;
  if (documentPage) return <OpenDocument page={documentPage} documents={documents} />;
  if (documents?.state !== 'read' || documents.count === 0) return <NoList documents={documents} loading={isWorking(state, 'documents.load')} />;
  return <All documents={documents} task={task} />;
}

export default function DocumentsScreen() {
  const { state: { project, example, task } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  const open = task?.state === 'read' ? task : null;
  return <Stack>{open && <Strip step={open.step} />}<Page task={open?.task} /></Stack>;
}
