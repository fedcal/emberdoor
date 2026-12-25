/** Dividing a task by hand (E-07): the parts, and for each condition the part it goes to. */
import { visibleText } from '../../core/tasks/suspect-text.mjs';
import { conditionsOf, FEWEST_PARTS, MOST_CONDITIONS, MOST_PARTS, partsGoTo, problemsOfSplit } from '../../core/tasks/split.mjs';
import { Button, Choice, Facts, Field, Frame, Heading, List, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState, Sign } from '../../ui/task-pieces.jsx';
import { Choices } from './choices.jsx';
import { conditionsNow } from './flow.mjs';
import { LeaveButton, LookFirst, Unseen, Who } from './form.jsx';
import { useSay } from './say.jsx';

function Part({ part, split, conditions, problems }) {
  const { t, session } = useInterface();
  const own = conditionsOf(split, conditions, part);
  const wrong = problems.find((one) => one.part === part && one.why !== 'empty')?.why;
  const number = part + 1;
  return (
    <Frame well role="group" labelledBy={`part-${part}`}>
      <Heading level={3} id={`part-${part}`}>{t('taskCreate.part', { number })}</Heading>
      <Field name={`part-title-${part}`} within={`part-${part}`} required label={t('tasks.new.name')} value={split.parts[part].title} problem={wrong && t(wrong === 'same' || wrong === 'missing' ? `taskCreate.part.${wrong}` : `tasks.new.${wrong}`)} onChange={(title) => session.typePart(part, title)} />
      {own.length > 0 && <List kind="bullets" items={own.map((one, i) => ({ key: String(i), content: <Words>{visibleText(one)}</Words> }))} />}
      {own.length === 0 && <Message id={`part-empty-${part}`} focusable tone="danger">{t('taskCreate.part.empty')}</Message>}
      {split.parts.length > FEWEST_PARTS && <Row><Button id={`remove-part-${part}`} name={t('taskCreate.part.remove.name', { number })} onPress={() => session.removePart(part)}>{t('taskCreate.part.remove')}</Button></Row>}
    </Frame>
  );
}

function Parts({ view: { split, problems }, conditions }) {
  const { t, session } = useInterface();
  const wrong = problems.split ? problemsOfSplit(split) : [];
  return (
    <Section id="parts-title" focusable lead title={t('taskCreate.parts')}>
      {split.parts.map((_, part) => <Part key={part} part={part} split={split} conditions={conditions} problems={wrong} />)}
      {split.parts.length < MOST_PARTS && <Row><Button id="add-part" onPress={session.addPart}>{t('taskCreate.part.add')}</Button></Row>}
    </Section>
  );
}

function Places({ view: { split }, conditions }) {
  const { t, session } = useInterface();
  const options = split.parts.map((_, part) => ({ value: String(part), text: t('taskCreate.part', { number: part + 1 }) }));
  return (
    <Section id="places" title={t('taskCreate.places')}>
      {conditions.map((one, i) => <Choice key={i} name={`place-${i}`} label={visibleText(one)} value={String(split.put[i])} options={options} onChange={(part) => session.putCondition(i, Number(part))} />)}
      <Words quiet>{t('taskCreate.places.all', { count: conditions.length })}</Words>
    </Section>
  );
}

/** A platform that gives the app no conditions: its text is never read as a list. */
function Written({ view }) {
  const { typed, task } = view;
  const { t, session } = useSay(task.source.provider);
  return <Section id="written" title={t('tasks.new.first')}><Field name="typed-conditions" label={t('taskCreate.typed')} hint={t('taskCreate.typed.hint')} lines={5} value={typed} onChange={session.typeConditions} /></Section>;
}

function KeepHere({ count }) {
  const { t, session } = useInterface();
  return (
    <Section id="task-next" title={t('tasks.next')} calls>
      <Words>{t('tasks.new.create.explain')}</Words>
      <Row><Button id="keep-parts" primary starts="taskCreate.keepParts" onPress={session.keepCreateHere}>{t('taskCreate.parts.here', { count })}</Button><LeaveButton word="taskCreate.split.leave" /></Row>
    </Section>
  );
}

function Nothing({ explain }) {
  const { t, session } = useInterface();
  return <PageState id="nothing-to-split" kind="empty" level={2} title={t('taskCreate.split.nothing')} actions={<Button id="to-tasks" primary onPress={() => session.show('tasks')}>{t('tasks.new.to-list')}</Button>}>{explain}</PageState>;
}

export function SplitTask({ view }) {
  const { t } = useInterface();
  const { task, split } = view;
  const place = partsGoTo(task);
  const isWritten = (task.fields.conditions?.read ?? []).length === 0;
  const conditions = conditionsNow(view);
  if (!place) return <Nothing explain={t('taskCreate.split.elsewhere')} />;
  if (!isWritten && conditions.length === 1) return <Nothing explain={t('taskCreate.split.one', { condition: visibleText(conditions[0]) })} />;
  const isReady = conditions.length > 1 && conditions.length <= MOST_CONDITIONS;
  const isHere = place === 'here';
  return (
    <Panels>
      <Panel as="main">
        {isWritten && <Written view={view} />}
        {!isReady && <Message id="more-conditions" tone="info">{t(conditions.length > MOST_CONDITIONS ? 'taskCreate.split.too-many' : 'taskCreate.split.more', { count: MOST_CONDITIONS })}</Message>}
        {isReady && <><Parts view={view} conditions={conditions} /><Places view={view} conditions={conditions} /></>}
      </Panel>
      <Panel as="side">
        {isReady && !isHere && <LookFirst starts="taskCreate.prepareParts"><LeaveButton word="taskCreate.split.leave" /></LookFirst>}
        {isReady && isHere && <KeepHere count={split.parts.length} />}
        {!isReady && <Section id="task-next" title={t('tasks.next')}><Words>{t('taskCreate.split.write-first')}</Words><Row><LeaveButton word="taskCreate.split.leave" /></Row></Section>}
        <Section id="why-split" title={t('taskCreate.split.about')}>
          <Facts pairs={[[t('taskCreate.split.conditions'), String(conditions.length)], [t('taskCreate.split.estimate'), <Row key="estimate"><Sign sign="not-known">{t('taskCreate.split.estimate.none')}</Sign></Row>]]} />
          <Words quiet>{t('taskCreate.split.by-hand')}</Words>
        </Section>
        {isHere ? <Unseen /> : <><Section id="split-where" title={t('taskCreate.send.where')}><Choices view={view} /></Section><Who view={view} /></>}
      </Panel>
    </Panels>
  );
}
