/** The analysis corrected by hand, one paragraph at a time, with what was before and what is now (E-14). */
import { changesIn } from '../../core/line-changes.mjs';
import { visible } from '../../core/plain.mjs';
import { SECTIONS } from '../../core/tasks/analysis.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Choice, Code, Difference, Disclosure, Field, Frame, Heading, Link, Message, Row, Section, Stack, Table, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { partId, pieceId } from './correcting.mjs';

const WORDS_IN_NAME = 6;
const shown = (text) => text.split('\n').map(visible).join('\n');
const firstWords = (text) => visible(text.split(/\s+/).slice(0, WORDS_IN_NAME).join(' '));
const titleOf = (t, language, id) => SECTIONS.find((one) => one.id === id)?.title[language] ?? t('analysis.moved.all');

/** The words of one piece, open, with what changes in sight before they are kept. */
function OpenPiece({ piece, edit: { text, lost } }) {
  const { t, session } = useInterface();
  const isChanged = text.trimEnd() !== piece.text;
  const isGone = text.trim() === '';
  return (
    <Stack>
      <Field name={pieceId(piece.field)} label={t('analysis.piece.label')} hint={t('analysis.piece.hint')} lines={5} value={text} onChange={session.typePiece} />
      {isChanged && <Difference label={t('analysis.changes')} lines={changesIn(piece.text, isGone ? '' : text).lines} />}
      {!isChanged && <Words quiet small>{t('analysis.piece.same')}</Words>}
      {lost && <Lost />}
      <Row>
        <Button id="keep-piece" starts="analysis.keep" disabled={!isChanged} onPress={session.keepPiece}>{t(isGone ? 'analysis.piece.delete' : 'analysis.piece.keep')}</Button>
        <Button id="leave-piece" onPress={session.leavePiece}>{t('analysis.piece.leave')}</Button>
      </Row>
    </Stack>
  );
}

/** What is typed is only in this window. It can be selected and copied where it is. */
function Lost() {
  const { t, session, state: { analysisEdit: { lost } } } = useInterface();
  return <Message id="analysis-lost" role="alert" tone="danger" body={<><Words strong>{t('analysis.lost')}</Words><Words>{t(`error.${lost}`)}</Words><Words>{t('analysis.lost.explain')}</Words><Row><Button id="save-piece" starts="analysis.type" onPress={session.savePiece}>{t('analysis.lost.again')}</Button></Row></>} />;
}

function Piece({ piece, partTitle, edit }) {
  const { t, session } = useInterface();
  const { field, kind, text, by, isMine } = piece;
  if (edit.field === field) return <Frame well><OpenPiece piece={piece} edit={edit} /></Frame>;
  if (kind === 'heading') return <Words strong>{shown(text)}</Words>;
  if (kind === 'code') return <Code framed>{shown(text)}</Code>;
  if (kind === 'table') return <><Table labelledBy={partTitle} columns={piece.columns.map(visible)} rows={piece.rows.map((cells, i) => ({ key: i, cells: piece.columns.map((_, at) => visible(cells[at] ?? '')) }))} /><Words quiet small>{t('analysis.table')}</Words></>;
  return (
    <Stack space="tight">
      <Words>{shown(text)}</Words>
      <Row>
        {isMine ? <Badge tone="info">{t('analysis.mine')}</Badge> : <Words quiet small>{by === null ? t('analysis.by.not-known') : t('analysis.by', { by: visible(by) })}</Words>}
        {edit.field === null && <Link id={`${pieceId(field)}-open`} role="button" name={t('analysis.piece.open.name', { title: firstWords(text) })} onPress={() => session.openPiece(field, text)}>{t('analysis.piece.open')}</Link>}
      </Row>
    </Stack>
  );
}

function Part({ part: { id, title, state, pieces, isChanged, changes }, edit }) {
  const { t, session } = useInterface();
  return (
    <Section bare level={3} focusable id={partId(id)} title={title}>
      {pieces.length === 0 && <Words quiet>{t('analysis.part.empty')}</Words>}
      {state === 'twice' && <Message tone="warning">{t('analysis.gap.section-twice', { which: title })}</Message>}
      {pieces.map((piece) => <Piece key={piece.field} piece={piece} partTitle={partId(id)} edit={edit} />)}
      {isChanged && edit.field === null && (
        <Stack space="tight">
          <Disclosure id={`analysis-changes-${id}`} title={t('analysis.changes.show')}><Difference label={t('analysis.changes')} lines={changes} /></Disclosure>
          <Row><Link id={`analysis-back-${id}`} role="button" name={t('analysis.back.name', { title })} onPress={() => session.putPartBack(id)}>{t('analysis.back')}</Link></Row>
        </Stack>
      )}
    </Section>
  );
}

/** Both texts whole, and nothing chosen beforehand: neither of the two goes away unseen. */
function Conflict({ conflict: { id, mine, theirs }, by, language, choices }) {
  const { t, session } = useInterface();
  const title = titleOf(t, language, id);
  return (
    <Frame well>
      <Heading level={4} id={`analysis-both-${id}`}>{title}</Heading>
      <Words label>{t('analysis.moved.theirs', { by })}</Words><Code framed>{shown(theirs)}</Code>
      <Words label>{t('analysis.moved.mine')}</Words><Code framed>{shown(mine)}</Code>
      <Choice inSight name={`analysis-choice-${id}`} within={`analysis-both-${id}`} label={t('analysis.moved.choose')} value={choices[id] ?? null} options={['mine', 'theirs'].map((value) => ({ value, text: t(`analysis.moved.keep.${value}`) }))} onChange={(value) => session.chooseText(id, value)} />
    </Frame>
  );
}

/** A version that arrived while the person was writing. */
function Moved({ edit: { view: { moved, language }, choices, field } }) {
  const { t, session, state: { settings } } = useInterface();
  if (!moved) return null;
  if (moved.kind !== 'newer') return <Message id="analysis-moved" focusable tone="warning">{t(`analysis.moved.${moved.kind}`)}</Message>;
  const { number, at, changed, conflicts, renumbered } = moved;
  const by = visible(moved.by);
  const isChosen = conflicts.every(({ id }) => choices[id]);
  const others = changed.map((id) => titleOf(t, language, id)).join(', ');
  return (
    <Stack>
      <Message id="analysis-moved" role="group" labelledBy="analysis-moved-title" focusable tone="warning" body={<><Words id="analysis-moved-title" strong>{t('analysis.moved', { number, by, at: when(at, settings.language) })}</Words>{others && <Words>{t('analysis.moved.changes', { parts: others })}</Words>}<Words>{t(conflicts.length > 0 ? 'analysis.moved.both' : 'analysis.moved.safe')}</Words>{renumbered.map(({ from, to }) => <Words key={from}>{t('analysis.moved.renumbered', { from, to })}</Words>)}</>} />
      {conflicts.map((conflict) => <Conflict key={conflict.id} conflict={conflict} by={by} language={language} choices={choices} />)}
      {field !== null && <Words quiet>{t('error.analysis-still-typing')}</Words>}
      {!isChosen && <Words quiet>{t('error.analysis-choose')}</Words>}
      <Row><Button id="join-analysis" starts="analysis.join" disabled={!isChosen || field !== null} onPress={session.joinAnalysis}>{t('analysis.moved.join', { number })}</Button></Row>
    </Stack>
  );
}

const REFUSED = ['number-moved', 'other-version', 'apart', 'branch-in-use', 'branch-moved', 'same-files', 'no-main-branch', 'no-commit'];
function Refused({ refused: { reason, numbers, folder } }) {
  const { t } = useInterface();
  return <Message id="analysis-refused" role="group" labelledBy="analysis-refused-title" focusable tone="danger" body={<><Words id="analysis-refused-title" strong>{t('analysis.refused')}</Words><Words>{t(`analysis.refused.${REFUSED.includes(reason) ? reason : 'unnamed'}`, { numbers: numbers.join(', '), folder: visible(folder ?? '') })}</Words></>} />;
}

/** What is there to save, and when the draft was last written. */
function Ending({ edit: { view, field, saved, refused, lost } }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const count = view.parts.filter(({ isChanged }) => isChanged).length;
  const why = field !== null ? 'error.analysis-still-typing' : view.moved ? 'analysis.save.moved' : count === 0 ? 'analysis.save.nothing' : null;
  return (
    <Section bare level={3} id="analysis-ending" title={t('analysis.ending')}>
      <Words>{t('analysis.ending.count', { count })}</Words>
      {!lost && <Words quiet small>{saved === null ? t('analysis.draft.none') : t('analysis.draft.at', { at: when(saved, language, 'exact') })}</Words>}
      {refused && <Refused refused={refused} />}
      <Words quiet>{t(why ?? 'analysis.save.explain')}</Words>
      <Row>
        <Button id="save-analysis" starts="analysis.save" disabled={why !== null} onPress={session.saveAnalysis}>{t('analysis.save')}</Button>
        <Button id="leave-correcting" onPress={session.leaveCorrecting}>{t('analysis.leave')}</Button>
        {saved !== null && <Button id="discard-analysis" starts="analysis.discard" onPress={session.discardAnalysis}>{t('analysis.discard')}</Button>}
      </Row>
    </Section>
  );
}

export function Correcting({ edit }) {
  const { t, state: { settings: { language } } } = useInterface();
  const { view, restored } = edit;
  return (
    <Stack>
      <Heading level={3} id="analysis-correcting" focusable>{t('analysis.correcting')}</Heading>
      <Words>{t('analysis.correcting.explain')}</Words>
      {restored && <Message id="analysis-restored" tone="success">{t('analysis.restored', { at: when(view.at, language, 'exact') })}</Message>}
      {view.isDamaged && <Message id="analysis-damaged" tone="warning">{t('analysis.damaged')}</Message>}
      <Moved edit={edit} />
      {view.parts.map((part) => <Part key={part.id} part={part} edit={edit} />)}
      <Ending edit={edit} />
    </Stack>
  );
}
