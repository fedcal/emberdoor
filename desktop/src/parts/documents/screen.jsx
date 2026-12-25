import { plain, visible } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { InTurns } from '../../ui/document.jsx';
import { Badge, Button, Code, ExampleNote, Message, OpenProject, Panel, Panels, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState } from '../../ui/task-pieces.jsx';
import { isWorking } from '../../core/session.mjs';
import { OpenDocument } from './reading.jsx';

/** One document, what is said of it, and the way to read it. `mark` stands beside the button. */
function Row({ one: { id, file, title }, mark, children }) {
  const { t, session } = useInterface();
  return (
    <Line title={title ?? visible(file.split('/').at(-1))} under={<Stack space="hair">{children && <Words quiet>{children}</Words>}<Code>{visible(file)}</Code></Stack>}
      end={<>{mark}<Button id={`read-${id}`} name={t('documents.open.name', { file: visible(file) })} onPress={() => session.openDocument(id)}>{t('documents.open')}</Button></>} />
  );
}

const rowsOf = (all, draw) => all.map((one) => ({ key: one.id ?? one.file, content: draw(one) }));

function Missing({ missing }) {
  const { t } = useInterface();
  if (missing === null) return <Section id="documents-missing" title={t('documents.missing')} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}><Words>{t('documents.missing.unknown')}</Words></Section>;
  const why = ({ from, others }) => { const title = from.title ?? visible(from.file); return others > 0 ? t('documents.missing.others', { title, count: others }) : t('documents.missing.why', { title }); };
  return (
    <Section id="documents-missing" focusable title={t('documents.missing')} badge={missing.length > 0 && <Badge tone="warning">{missing.length}</Badge>}>
      {missing.length === 0 ? <Words quiet>{t('documents.missing.none')}</Words> : <InTurns kind="lines" items={rowsOf(missing, (one) => <Line title={<Code>{visible(one.file)}</Code>} under={why(one)} />)} />}
    </Section>
  );
}

function Old({ old }) {
  const { t, state: { settings: { language } } } = useInterface();
  const why = ({ because, date }) => t('documents.old.why', { file: visible(because.file), changed: when(because.date, language), own: when(date, language) });
  return (
    <Section id="documents-old" focusable title={t('documents.old')} badge={old.length > 0 && <Badge tone="warning">{old.length}</Badge>}>
      {old.length === 0 ? <Words quiet>{t('documents.old.none')}</Words> : <InTurns kind="lines" items={rowsOf(old, (one) => <Row one={one} mark={<Badge tone="warning">{t('documents.old.word')}</Badge>}>{why(one)}</Row>)} />}
    </Section>
  );
}

function Fine({ fine }) {
  const { t } = useInterface();
  return (
    <Section id="documents-fine" focusable title={t('documents.fine')} badge={fine.length > 0 && <Badge tone="success">{fine.length}</Badge>}>
      <Words quiet>{t(fine.length === 0 ? 'documents.fine.none' : 'documents.fine.why')}</Words>
      {fine.length > 0 && <InTurns kind="lines" items={rowsOf(fine, (one) => <Row one={one} />)} />}
    </Section>
  );
}

/** Without the history these are all the pages, and one sentence above them says why nothing more is known. */
function Unknown({ unknown, history }) {
  const { t } = useInterface();
  if (unknown.length === 0) return null;
  return (
    <Section id="documents-unknown" focusable title={history ? t('documents.unknown', { count: unknown.length }) : t('documents.others')} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}>
      {history && <Words quiet>{t('documents.unknown.explain')}</Words>}
      <InTurns kind="lines" items={rowsOf(unknown, (one) => <Row one={one}>{history ? t(`documents.why.${one.why}`) : null}</Row>)} />
    </Section>
  );
}

function Side({ documents: { folders, count, more, links, at }, task }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  return (
    <Panel as="side">
      <Section id="documents-where" title={t('documents.where')}>
        <InTurns items={folders.map(({ folder, count: here }) => ({ key: folder, content: <>{folder === '' ? <Words>{t('documents.where.top')}</Words> : <Code>{visible(folder)}</Code>}<Words quiet small>{t('documents.where.count', { count: here })}</Words></> }))} />
        {more > 0 && <Message tone="unmeasured">{t('documents.where.more', { count, more })}</Message>}
        {links.length > 0 && <Words quiet>{t('documents.where.links', { count: links.length })}</Words>}
        <Words quiet>{t('documents.where.at', { time: when(at, language, 'hour') })}</Words>
        <Button id="load-documents" starts="documents.load" onPress={session.loadDocuments}>{t('documents.load-again')}</Button>
      </Section>
      {task && <Section id="documents-task" title={t('documents.task')}><Button id="back-to-task" onPress={() => session.show('task')}>{t('documents.task.back', { key: plain(task.key) })}</Button></Section>}
    </Panel>
  );
}

function All({ documents, task }) {
  const { t, session } = useInterface();
  const { history, missing, old, fine, unknown } = documents;
  return (
    <Panels>
      <Panel as="main">
        {!history && <PageState id="documents-history" kind="error" level={2} title={t('documents.history')} kept={t('documents.history.kept')} actions={<Button id="load-again" starts="documents.load" onPress={session.loadDocuments}>{t('documents.load-again')}</Button>}>{t('documents.history.explain')}</PageState>}
        {task && <Section id="documents-update" title={t('documents.update', { key: plain(task.key) })} badge={<Badge tone="unmeasured">{t('documents.not-known')}</Badge>}><Words>{t('documents.update.unknown')}</Words></Section>}
        <Missing missing={missing} />
        {history && <><Old old={old} /><Fine fine={fine} /></>}
        <Unknown unknown={unknown} history={history} />
      </Panel>
      <Side documents={documents} task={task} />
    </Panels>
  );
}

/** Nothing to list: they are being read, there is none, or the list could not be made. */
function NoList({ documents, loading }) {
  const { t, session } = useInterface();
  if (loading) return <PageState id="documents-loading" kind="loading" level={2} title={t('documents.loading')} />;
  const again = <Button id="load-documents" primary starts="documents.load" onPress={session.loadDocuments}>{t(documents ? 'documents.load-again' : 'documents.load')}</Button>;
  if (documents?.state === 'read') return <PageState id="documents-none" kind="empty" level={2} word={t('documents.none.word')} title={t('documents.none')} actions={again}>{t('documents.none.explain')}</PageState>;
  return <PageState id="documents-failed" kind="error" level={2} title={t('documents.failed')} actions={again}>{t(documents ? `documents.state.${documents.state}` : 'documents.failed.explain')}</PageState>;
}

export default function DocumentsScreen() {
  const { state } = useInterface();
  const { project, example, documents, documentPage, task } = state;
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  if (documentPage) return <OpenDocument page={documentPage} documents={documents} />;
  if (documents?.state !== 'read' || documents.count === 0) return <NoList documents={documents} loading={isWorking(state, 'documents.load')} />;
  return <All documents={documents} task={task?.state === 'read' ? task.task : null} />;
}
