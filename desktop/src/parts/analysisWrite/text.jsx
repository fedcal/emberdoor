/** The words of the analysis: one field for each part, with a hint that stays on the page and out of the document (E-41). */
import { visible } from '../../core/plain.mjs';
import { NOTHING_TO_SAY } from '../../core/tasks/analysis-phrases.mjs';
import { Badge, Button, Code, Field, Fields, Frame, Heading, Link, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { hasWords, problemOf, questionsOf, valueOf } from './fields.mjs';

const FEW = 2;
const SOME = 4;
const MANY = 8;
const linesFor = (text) => (!hasWords(text) ? FEW : text.length > 400 ? MANY : SOME);
const partPlace = (id) => `write-part-${id}`;

function isWritten(now, { id, isInFile, words }) {
  if (id === 'proofs') return now.view.conditions.rows.some(({ id: which }) => hasWords(valueOf(now, `condition:${which}:what`)));
  if (id === 'questions' && !isInFile && now.view.questions.state === 'rows') return now.view.questions.isNone || questionsOf(now).some(({ ask }) => hasWords(ask));
  return isInFile ? words !== '' : hasWords(valueOf(now, `part:${id}`));
}

/** The twelve parts, each with whether something is written there. */
function Contents({ now }) {
  const { t, session } = useInterface();
  const line = (part) => ({ key: part.id, content: <Row><Link id={`write-go-${part.id}`} role="button" onPress={() => session.moveTo(part.isInFile || ['proofs', 'questions'].includes(part.id) ? `write-title-${part.id}` : partPlace(part.id))}>{part.title}</Link>{isWritten(now, part) ? <Badge tone="success">{t('analysisWrite.part.written')}</Badge> : <Words quiet small>{t('analysisWrite.part.empty')}</Words>}</Row> });
  return <Section id="write-contents" title={t('analysisWrite.parts')}><List kind="numbers" items={now.view.parts.map(line)} /></Section>;
}

/** A part with titles, code or a table in it, or that is there twice: it is shown, and changed elsewhere. */
function InFile({ part: { id, title, words, state }, toParagraphs }) {
  const { t } = useInterface();
  return (
    <Frame well>
      <Heading level={3} id={`write-title-${id}`} focusable>{title}</Heading>
      {words && <Code framed>{words.split('\n').map(visible).join('\n')}</Code>}
      <Words quiet small>{t(state === 'twice' ? 'analysisWrite.part.twice' : 'analysisWrite.part.in-file')}</Words>
      {state !== 'twice' && <Row><Button id={`write-paragraphs-${id}`} name={t('analysisWrite.part.paragraphs.name', { title })} onPress={toParagraphs}>{t('analysisWrite.part.paragraphs')}</Button></Row>}
    </Frame>
  );
}

function Written({ now, part: { id, title } }) {
  const { t, session } = useInterface();
  const { language, touches } = now.view;
  const field = `part:${id}`;
  const text = valueOf(now, field);
  const problem = problemOf(now, field);
  const nothing = NOTHING_TO_SAY[language][id];
  return (
    <Stack space="tight">
      <Field name={partPlace(id)} label={title} hint={t(`analysisWrite.hint.${id}`)} lines={linesFor(text)} value={text} problem={problem && t(`error.analysis-${problem}`)} onChange={(value) => session.typeInForm(field, value)} />
      {id === 'changes' && <Row><Link id="write-go-touches" role="button" onPress={() => session.showInForm('touches', 'write-touches')}>{t('analysisWrite.part.touches', { unknown: touches.unknown, count: Object.keys(touches.rows).length })}</Link></Row>}
      {nothing && !hasWords(text) && <Row><Link id={`write-none-${id}`} role="button" name={t('analysisWrite.part.none.name', { title })} onPress={() => session.chooseInForm(field, nothing)}>{t('analysisWrite.part.none')}</Link></Row>}
    </Stack>
  );
}

function Proofs({ now: { view: { conditions: { rows } } }, title }) {
  const { t, session } = useInterface();
  return (
    <Frame well>
      <Heading level={3} id="write-title-proofs" focusable>{title}</Heading>
      <Words>{t('analysisWrite.proofs')}</Words>
      <Row><Button id="write-go-conditions" onPress={() => session.showInForm('conditions', 'write-conditions')}>{rows.length > 0 ? t('analysisWrite.proofs.go', { count: rows.length }) : t('analysisWrite.proofs.write')}</Button></Row>
    </Frame>
  );
}

function Questions({ now, title }) {
  const { t, session } = useInterface();
  const { questions: { isNone }, language } = now.view;
  const rows = questionsOf(now);
  const problem = problemOf(now, 'questions');
  const nothing = NOTHING_TO_SAY[language].questions;
  return (
    <Frame well>
      <Heading level={3} id="write-title-questions" focusable>{title}</Heading>
      <Words quiet small>{t('analysisWrite.hint.questions')}</Words>
      {rows.map(({ ask, answer }, i) => (
        <Fields key={i}>
          <Field name={`write-question-${i}`} label={t('analysisWrite.question', { number: i + 1 })} lines={FEW} value={ask} onChange={(value) => session.typeQuestion(i, 'ask', value)} />
          <Field name={`write-answer-${i}`} label={t('analysisWrite.answer', { number: i + 1 })} lines={FEW} value={answer} onChange={(value) => session.typeQuestion(i, 'answer', value)} />
        </Fields>
      ))}
      {problem && <Message id="write-questions-problem" tone="danger">{t(`error.analysis-${problem}`)}</Message>}
      {isNone && rows.length === 0 && <Words>{nothing}</Words>}
      <Row>
        <Button id="add-question" onPress={session.addQuestion}>{t('analysisWrite.question.add')}</Button>
        {!isNone && rows.length === 0 && <Link id="no-questions" role="button" onPress={() => session.sayNoQuestion(nothing)}>{t('analysisWrite.question.none')}</Link>}
      </Row>
    </Frame>
  );
}

function Part({ now, part, toParagraphs }) {
  if (part.id === 'proofs') return <Proofs now={now} title={part.title} />;
  if (part.isInFile) return <InFile part={part} toParagraphs={toParagraphs} />;
  if (part.id === 'questions' && now.view.questions.state === 'rows') return <Questions now={now} title={part.title} />;
  return <Written now={now} part={part} />;
}

export function TheText({ now, toParagraphs }) {
  const { t } = useInterface();
  return (
    <>
      <Contents now={now} />
      <Section id="write-text" title={t('analysisWrite.tab.text')}>{now.view.parts.map((part) => <Part key={part.id} now={now} part={part} toParagraphs={toParagraphs} />)}</Section>
    </>
  );
}
