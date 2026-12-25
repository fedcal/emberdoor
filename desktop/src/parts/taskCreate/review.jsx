/** What is about to be created, whole, and with the account that does it. It is what the computer's side has ready, and nothing else is sent. */
import { shownKey } from '../../core/tasks/create.mjs';
import { visibleText } from '../../core/tasks/suspect-text.mjs';
import { Button, Facts, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { WriteReview } from '../../ui/task-pieces.jsx';
import { isOut, numberIn, pendingIn } from './flow.mjs';
import { useSay } from './say.jsx';

/** The call that makes a task is `issue` on GitHub and `create` on Jira. */
const NAMES = { issue: 'title', create: 'title', project: 'board', status: 'status' };

function One({ item: { id, title, provider, preview, result } }) {
  const { t } = useSay(provider);
  const { account, calls } = preview;
  const lineOf = (name, value) => t('taskCreate.line', { name: t(`taskCreate.field.${name}`), value: visibleText(value) });
  const lines = calls.flatMap(({ what, after, more = [] }) => [lineOf(NAMES[what], after), ...more.map(({ name, value }) => lineOf(name, value === '' ? t('taskCreate.nothing') : value))]);
  const isNew = NAMES[calls[0].what] === 'title';
  const has = (wanted) => calls[0].more?.some(({ name }) => name === wanted);
  const absent = isNew ? [...(has('kind') ? [] : [lineOf('kind', t('taskCreate.none-sent'))]), ...(has('assignee') ? [] : [lineOf('assignee', t('taskCreate.nobody'))])] : [];
  return (
    <WriteReview id={`review-${id}`} title={visibleText(title)} what={t(isNew ? 'taskCreate.review.new' : 'taskCreate.review.rest', { account, key: shownKey(result?.calls[0].made ?? '') })}
      adds={{ title: t('taskCreate.review.adds'), items: [...lines, ...absent] }} facts={[[t('taskCreate.review.back'), t(isNew ? 'taskCreate.review.back.say' : 'taskCreate.review.back.rest')], [t('taskCreate.review.cannot'), t('taskCreate.review.cannot.say')]]} />
  );
}

export function Review({ view: { items, task, mode } }) {
  const pending = pendingIn(items);
  const { t, session } = useSay(pending[0].provider);
  const there = items.filter(isOut).filter(({ preview }) => !preview);
  const count = pending.length;
  const calls = Math.max(...pending.map(({ preview }) => preview.calls.length));
  const isRest = pending.every(({ preview }) => preview.done > 0);
  const word = isRest ? 'taskCreate.create.rest' : count > 1 ? 'taskCreate.create.parts' : 'taskCreate.create';
  return (
    <Panels>
      <Panel as="main"><Section id="review" lead title={t('taskCreate.review')}>{pending.map((item) => <One key={item.id} item={item} />)}</Section></Panel>
      <Panel as="side">
        <Section id="task-next" title={t('tasks.next')} calls>
          <Words>{t(count > 1 ? 'taskCreate.review.each' : 'taskCreate.review.right')}</Words>
          <Row><Button id="create" primary starts="taskCreate.send" onPress={session.sendCreate}>{t(word, { count })}</Button><Button id="back-to-form" onPress={session.leavePreview}>{t('taskCreate.back')}</Button></Row>
          {calls > 1 && <Message tone="info">{t('taskCreate.review.calls', { count: calls })}</Message>}
        </Section>
        {mode === 'split' && <Section id="whole" title={t('taskCreate.whole')}><Words>{t('taskCreate.whole.stays', { key: task.key })}</Words></Section>}
        {there.length > 0 && <Section id="there" title={t('taskCreate.there')}><Facts pairs={there.map((item) => [visibleText(item.title), numberIn(item) ? shownKey(numberIn(item)) : t('taskCreate.there.not-over')])} /></Section>}
      </Panel>
    </Panels>
  );
}
