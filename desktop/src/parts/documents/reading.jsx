/** One document, open: laid out, as it is written, a part of it, or the reason why it is none of these. It offers nothing to approve. */
import { visible } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { DocumentPage, InTurns } from '../../ui/document.jsx';
import { Button, Code, Frame, Heading, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { OLD, placeOf, TOP } from './part.mjs';

const MEGA = 1_000_000;
const KILO = 1000;
/** A size as a person reads it, in their language. */
function sizeOf(bytes, t, language) {
  const [unit, value] = bytes >= MEGA ? ['mega', bytes / MEGA] : ['kilo', bytes / KILO];
  return t(`documents.size.${unit}`, { value: new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value) });
}

const GROUPS = ['old', 'fine', 'unknown', 'waiting'];
/** The entry of the list for a document, and the group where the way back leads. */
export function entryOf(documents, id) {
  for (const group of GROUPS) { const entry = documents?.[group]?.find((one) => one.id === id); if (entry) return { ...entry, group: `documents-${group}` }; }
  return { title: null, date: null, group: 'title' };
}

const partName = (t, { title, piece, pieces }) => {
  const name = title === null || title === '' ? t('documents.part.start') : title;
  return pieces > 1 ? t('documents.part.piece', { title: name, piece, pieces }) : name;
};

/** The way back, and who changed the document last. */
function Top({ entry, file }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const title = entry.title ?? visible(file);
  return (
    <Row>
      <Button id="documents-all" icon="M15 5l-7 7 7 7" onPress={() => session.closeDocument(entry.group)}>{t('documents.all')}</Button>
      <Words quiet>{entry.date ? t('documents.last', { title, author: visible(entry.author), date: when(entry.date, language) }) : t('documents.last.unknown', { title })}</Words>
    </Row>
  );
}

/** An old document says so before its text, with the same fact as in the list, and one whose age is not known says why. */
function Age({ entry: { because, date, why: unknown, group } }) {
  const { t, state: { settings: { language } } } = useInterface();
  if (group === 'documents-waiting') return <Words id="document-age" quiet>{t('documents.age.waiting')}</Words>;
  if (unknown) return <Words id="document-age" quiet>{t('documents.age.unknown', { why: t(`documents.why.${unknown}`) })}</Words>;
  if (!because) return null;
  const why = t('documents.old.why', { file: visible(because.file), changed: when(because.date, language), own: when(date, language) });
  return <Message id={OLD} role="group" labelledBy="document-old-words" focusable tone="warning" body={<Words id="document-old-words">{t('documents.old.open', { why })}</Words>} />;
}

const ShowFile =({ id }) => { const { t, session } = useInterface(); return <Button id="show-document" starts="documents.show" onPress={() => session.showDocument(id)}>{t('documents.show')}</Button>; };

function Parts({ page: { parts, size } }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const items = parts.map((part, i) => ({ key: i, content: <Button id={`part-${i}`} starts="documents.read" onPress={() => session.openDocumentPart(i)}>{partName(t, part)}</Button> }));
  return <Section bare level={3} id="document-parts" title={t('documents.choose')}><Words>{t('documents.choose.explain', { size: sizeOf(size, t, language) })}</Words><InTurns items={items} /></Section>;
}

/** Where this part stands in the file, and the ones beside it. */
function Around({ parts, part }) {
  const { t, session } = useInterface();
  const beside = (i, key) => parts[i] && <Button id={`part-${key}`} starts="documents.read" onPress={() => session.openDocumentPart(i)}>{t(`documents.part.${key}`)}</Button>;
  return (
    <Message id="document-part" tone="info" body={(
      <Stack space="tight">
        <Words strong>{t('documents.part.at', { number: part + 1, count: parts.length, title: partName(t, parts[part]) })}</Words>
        <Words>{t('documents.part.cut')}</Words>
        <Row>{beside(part - 1, 'before')}{beside(part + 1, 'after')}<Button id="document-parts" starts="documents.read" onPress={() => session.openDocumentPart(null)}>{t('documents.part.all')}</Button></Row>
      </Stack>
    )} />
  );
}

const PLAIN = ['heavy', 'not-shown-whole'];
function AsWritten({ page: { reason, text } }) {
  const { t } = useInterface();
  return <><Message id="document-plain" tone="warning" body={<><Words strong>{t('documents.plain')}</Words><Words>{t(`documents.plain.${PLAIN.includes(reason) ? reason : 'unnamed'}`)}</Words></>} /><Code framed>{text}</Code></>;
}

const REFUSED = ['outside', 'link', 'no-file', 'absent', 'unreadable', 'too-large', 'not-utf8'];
/** A file that could not be read has no size. */
function Refused({ page: { reason, size } }) {
  const { t, state: { settings: { language } } } = useInterface();
  const why = REFUSED.includes(reason) ? reason : 'unnamed';
  return <PageState id="document-refused" kind="error" title={t('documents.refused')}>{t(`documents.refused.${why}`, { size: size === null ? t('documents.not-known') : sizeOf(size, t, language) })}</PageState>;
}

function Content({ page }) {
  const { t, session } = useInterface();
  const { state, file, parts, part } = page;
  // The keyboard goes to this name whatever is under it: the button that was pressed is no longer there.
  const head = <><Heading level={2} id={TOP} focusable>{visible(file.split('/').at(-1))}</Heading><Code>{visible(file)}</Code>{parts && part !== null && <Around parts={parts} part={part} />}</>;
  if (state === 'choose') return <Frame>{head}<Parts page={page} /></Frame>;
  if (state === 'empty') return <Frame>{head}<PageState id="document-empty" kind="empty" word={t('documents.none.word')} title={t('documents.empty')}>{t('documents.empty.explain')}</PageState></Frame>;
  if (state === 'refused') return <Frame>{head}<Refused page={page} /></Frame>;
  if (state === 'plain') return <Frame>{head}<AsWritten page={page} /></Frame>;
  return <DocumentPage key={page.reading} page={page} name={visible(file)} placeOf={placeOf} onFollow={session.followDocumentLink} onHeading={session.moveToHeading}>{head}</DocumentPage>;
}

export function OpenDocument({ page, documents }) {
  const entry = entryOf(documents, page.id);
  return <Stack><Top entry={entry} file={page.file} /><Age entry={entry} /><Content page={page} /><Row><ShowFile id={page.id} /></Row></Stack>;
}
