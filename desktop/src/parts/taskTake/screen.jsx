import { useEffect } from 'react';
import { Button, Field, Loading, Message, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { WriteReview } from '../../ui/task-pieces.jsx';

const COLUMNS = ['what', 'before', 'after'];
const WARNED = Object.freeze({ 'no-map': 'taskTake.no-map', 'map-unread': 'taskTake.map-unread', 'no-me': 'taskTake.no-me', 'holder-unread': 'taskTake.holder-unread', gone: 'taskTake.gone', 'old-card': 'taskTake.old-card', 'not-offered': 'taskTake.not-offered', 'needs-fields': 'taskTake.needs-fields' });

/** Why something was not read or written, in the words of the one path for writing. */
function Why({ reason, detail }) {
  const { t } = useInterface();
  if (!reason) return null;
  return <><Words>{t(`task.write.reason.${reason}`)}</Words>{detail && <Words quiet>{t(`task.write.detail.${detail}`)}</Words>}</>;
}

/** What was written and what was not, when a press ended after the first thing. */
function Half({ answer: { outcome, done, left } }) {
  const { t } = useInterface();
  const named = (kinds) => kinds.map((kind) => t(`taskTake.kind.${kind}`)).join(', ');
  return <Message id="take-half" tone="warning">{t(outcome === 'unknown' ? 'taskTake.half.unknown' : 'taskTake.half', { done: named(done), left: named(left) })}</Message>;
}

/** What the last press came to, when it did not end well. */
function Answer({ answer }) {
  const { t, session } = useInterface();
  if (!answer || ['done', 'why', 'stale'].includes(answer.outcome)) return null;
  const half = answer.done?.length > 0;
  // Written there and not kept here: the notice says that, and the panel only what was left out.
  if (answer.outcome === 'not-kept') return answer.left.length > 0 ? <Half answer={answer} /> : null;
  if (answer.outcome === 'cancelled') return half ? <Half answer={answer} /> : null;
  if (answer.outcome === 'unknown') {
    return (
      <>
        {half ? <Half answer={answer} /> : <Message id="take-unknown" tone="unmeasured">{t('taskTake.outcome.unknown')}</Message>}
        {answer.writeId && <Button id="look-take" onPress={() => session.lookTake(answer.writeId)}>{t('taskTake.look')}</Button>}
      </>
    );
  }
  return (
    <>
      {half ? <Half answer={answer} /> : <Message id="take-failed" tone="warning">{t('taskTake.refused')}</Message>}
      <Why reason={answer.reason} detail={answer.detail} />
    </>
  );
}

/** How many are open, and what the group says about that. Nobody else's are counted. */
function Open({ view, why, missing }) {
  const { t, session } = useInterface();
  const limit = view.limit === null ? t(view.limitRead ? 'taskTake.limit.none' : 'taskTake.limit.unknown') : t('taskTake.limit', { count: view.limit });
  return (
    <>
      <Words>{view.open === null ? t('taskTake.open.unknown') : t('taskTake.open', { count: view.open.length })}</Words>
      <Words quiet>{limit}</Words>
      {view.over && (
        <>
          <Message id="take-over-limit" tone="warning">{t('taskTake.over')}</Message>
          {view.open.map(({ key, title }) => <Words key={key}>{`${key} ${title}`}</Words>)}
          <Field name="take-why" label={t('taskTake.why')} hint={t('taskTake.why.hint')} problem={missing ? t('taskTake.why.missing') : undefined} value={why} onChange={session.writeWhy} />
        </>
      )}
    </>
  );
}

function Ready({ view, why, answer }) {
  const { t, session } = useInterface();
  const rows = view.rows.map(({ what, before, after }) => ({ key: what, field: t(`taskTake.what.${what}`), before, after }));
  const half = answer?.done?.length > 0;
  return (
    <>
      {view.moved && <Message id="take-moved" tone="info">{t(view.moved.isState ? 'taskTake.moved.state' : 'taskTake.moved', view.moved)}</Message>}
      {view.state === 'local'
        ? <><Words strong>{t('taskTake.local')}</Words><Words>{t('taskTake.local.say')}</Words></>
        : <WriteReview id="take-review" title={t('taskTake.changes')} columns={COLUMNS.map((one) => t(`taskTake.column.${one}`))} rows={rows} note={t('taskTake.as', { account: view.account })} unknown={t('taskTake.unknown')} blank={t('taskTake.nothing')} />}
      <Open view={view} why={why} missing={answer?.outcome === 'why'} />
      <Words quiet small>{t('taskTake.unsent')}</Words>
      <Button id="take" starts="taskTake.take" onPress={session.take}>{t(half ? 'taskTake.rest' : 'taskTake.yes')}</Button>
      {view.state !== 'local' && <Words quiet small>{t('taskTake.yes.see')}</Words>}
    </>
  );
}

function Taken({ view, taskId }) {
  const { t, session } = useInterface();
  return (
    <>
      <Message id="taken" tone="warning">{t('taskTake.taken')}</Message>
      <Words>{t('taskTake.taken.say', { who: view.holders.join(', ') })}</Words>
      <Button id="another" onPress={() => session.show('tasks')}>{t('taskTake.another')}</Button>
      <Button id="take-over" onPress={() => session.readTake(taskId, { takeOver: true })}>{t('taskTake.take-over')}</Button>
    </>
  );
}

function Body({ taskId, view, why, answer }) {
  const { t, session } = useInterface();
  if (view.state === 'ready' || view.state === 'local') return <Ready view={view} why={why} answer={answer} />;
  if (view.state === 'taken') return <Taken view={view} taskId={taskId} />;
  if (view.state === 'mine') return <><Words strong>{t('taskTake.mine')}</Words><Words>{t('taskTake.mine.say')}</Words></>;
  if (view.state === 'failed') return <Message id="take-error" tone="warning">{t(`error.${view.error}`)}</Message>;
  if (view.state === 'unread') return <><Message id="take-unread" tone="unmeasured">{t('taskTake.holder-unread')}</Message><Why reason={view.reason} detail={view.detail} /></>;
  if (view.state === 'refused') {
    return (
      <>
        <Message id="take-refused" tone="warning">{t('taskTake.refused')}</Message>
        <Why reason={view.reason} detail={view.detail} />
        {view.writeId && <Button id="look-take" onPress={() => session.lookTake(view.writeId)}>{t('taskTake.look')}</Button>}
      </>
    );
  }
  return (
    <>
      <Message id="take-stopped" tone="warning">{t(WARNED[view.state])}</Message>
      {['no-map', 'not-offered'].includes(view.state) && <Button id="match" onPress={() => session.show('taskStates')}>{t('taskTake.match')}</Button>}
    </>
  );
}

export default function TaskTake({ taskId }) {
  const { t, state, session } = useInterface();
  const panel = state.taskTake?.id === taskId ? state.taskTake : null;
  useEffect(() => { session.readTake(taskId); }, [session, taskId, state.project?.path]);
  return (
    <>
      <Answer answer={panel?.answer} />
      {panel?.view ? <Body taskId={taskId} view={panel.view} why={panel.why} answer={panel.answer} /> : <Loading title={t('taskTake.reading')} />}
      {panel?.view && <Button id="read-take" onPress={() => session.readTake(taskId)}>{t('taskTake.again')}</Button>}
    </>
  );
}
