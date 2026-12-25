/**
 * A question of an agent, for every page that has one. `question` is what `engine.question` gives, with the `id` of the question.
 * A permission is seen whole before a yes, and the yes is asked for again in a dialog of the system, which is the engine's. Of
 * one that could not be shown whole only a no is taken. `onAnswer(reply)` gets the reply of interface 3.5.
 */
import { useState } from 'react';
import { isBlocking, questionText } from '../core/engine/analysis-run.mjs';
import { Badge, Button, Choice, Code, Facts, Message, Row, Section, Stack, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';
import { TickList } from './task-pieces.jsx';

function Permission({ question: { id, tool, lines, whole, print }, onAnswer }) {
  const { t } = useInterface();
  return (
    <>
      <Words>{t('analysisRun.question.permission', { tool })}</Words>
      <Facts pairs={lines.map(({ name, text }) => [name, <Code key={name} framed>{text}</Code>])} />
      {!whole && <Message tone="warning">{t('analysisRun.question.cut')}</Message>}
      <Row>
        {whole && <Button id={`question-${id}-yes`} starts="analysisRun.answer" onPress={() => onAnswer({ allow: true, shown: print })}>{t('analysisRun.question.yes')}</Button>}
        <Button id={`question-${id}-no`} starts="analysisRun.answer" onPress={() => onAnswer({ allow: false })}>{t('analysisRun.question.no')}</Button>
      </Row>
    </>
  );
}

function Ask({ id, ask: { key, text, several, options }, chosen, onChange }) {
  const { t } = useInterface();
  const name = `question-${id}-${key}`;
  const label = questionText(text);
  return (
    <Stack space="close">
      {isBlocking(text) && <Badge tone="warning">{t('analysisRun.question.blocks')}</Badge>}
      {several && <Words strong>{label}</Words>}
      {several
        ? <TickList id={name} label={label} items={options.map((one) => ({ id: one.key, label: one.label, help: one.more }))} chosen={chosen} onChange={onChange} />
        : <Choice inSight name={name} label={label} value={chosen[0] ?? ''} options={options.map((one) => ({ value: one.key, text: one.more ? `${one.label}: ${one.more}` : one.label }))} onChange={(value) => onChange([value])} />}
    </Stack>
  );
}

function Choosing({ question: { id, asks, whole, print }, onAnswer }) {
  const { t } = useInterface();
  const [choices, choose] = useState({});
  const isDone = asks.every(({ key }) => choices[key]?.length > 0);
  if (!whole) {
    return (
      <>
        <Message tone="warning">{t('analysisRun.question.cut')}</Message>
        {asks.map(({ key, text }) => <Words key={key}>{questionText(text)}</Words>)}
        <Row><Button id={`question-${id}-no`} starts="analysisRun.answer" onPress={() => onAnswer({ allow: false })}>{t('analysisRun.question.none')}</Button></Row>
      </>
    );
  }
  return (
    <>
      {asks.map((ask) => <Ask key={ask.key} id={id} ask={ask} chosen={choices[ask.key] ?? []} onChange={(keys) => choose({ ...choices, [ask.key]: keys })} />)}
      <Row>
        <Button id={`question-${id}-send`} disabled={!isDone} starts="analysisRun.answer" onPress={() => onAnswer({ choices, shown: print })}>{t('analysisRun.question.send')}</Button>
        <Button id={`question-${id}-no`} starts="analysisRun.answer" onPress={() => onAnswer({ allow: false })}>{t('analysisRun.question.none')}</Button>
      </Row>
    </>
  );
}

export function Question({ question, by, onAnswer }) {
  const { t } = useInterface();
  const Kind = question.about === 'permission' ? Permission : Choosing;
  return (
    <Section id={`question-${question.id}`} level={4} calls title={by ? t('analysisRun.question.of', { name: by }) : t('analysisRun.question.title')}>
      <Kind question={question} onAnswer={onAnswer} />
    </Section>
  );
}
