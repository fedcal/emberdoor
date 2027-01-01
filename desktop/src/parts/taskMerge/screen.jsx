import { useEffect } from 'react';
import { Button, Loading, Message, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { WriteReview } from '../../ui/task-pieces.jsx';

const SHORT = 8;
const COLUMNS = ['what', 'before', 'after'];
const STOPPED = Object.freeze({ gone: 'taskMerge.gone', 'not-github': 'taskMerge.not-github', 'no-pull': 'taskMerge.no-pull', 'many-pulls': 'taskMerge.many-pulls' });
/** The result that a person reads is that of the branch on this computer. */
const RESULT = Object.freeze({ 'moved-since-result': 'taskMerge.moved-since-result', 'not-read-here': 'taskMerge.not-read', 'not-readable-here': 'taskMerge.unreadable' });
const NOT_KNOWN = ['not-computed', 'checks-not-known', 'not-read-here', 'not-readable-here'];

/** Why something was not read or merged, in the words of the one path for writing. */
function Why({ reason, detail }) {
  const { t } = useInterface();
  if (RESULT[detail]) return <Words>{t(RESULT[detail])}</Words>;
  if (!reason) return null;
  return <><Words>{t(`task.write.reason.${reason}`)}</Words>{detail && <Words quiet>{t(`task.write.detail.${detail}`)}</Words>}</>;
}

/** What the last press came to, when nothing was merged. That it was merged, and that nobody knows, is read from the platform. */
function Answer({ answer }) {
  const { t } = useInterface();
  if (!answer || !['refused', 'partly'].includes(answer.outcome)) return null;
  return <><Message id="merge-refused" tone="warning">{t('taskMerge.refused')}</Message><Why reason={answer.reason} detail={answer.detail} /></>;
}

/** A merge whose end nobody knows: the only thing to do is to look. */
function Held({ writeId }) {
  const { t, session } = useInterface();
  if (!writeId) return null;
  return (
    <>
      <Message id="merge-unknown" tone="unmeasured">{t('taskMerge.unknown')}</Message>
      <Button id="look-merge" onPress={() => session.lookMerge(writeId)}>{t('taskMerge.look')}</Button>
    </>
  );
}

/** The one thing to do about what stands in the way, when the app can take the person there. */
function Way({ blocker }) {
  const { t, session } = useInterface();
  if (!RESULT[blocker.detail] && !['moved-head', 'checks-red'].includes(blocker.detail)) return null;
  return <Button id="merge-result" onPress={() => session.moveTo('panel-result')}>{t('taskMerge.result')}</Button>;
}

/** The task is not at the merge yet, or a fact is missing without which nobody can say that it is. */
function NotYet({ notYet: { why: [name, values], missing } }) {
  const { t } = useInterface();
  if (missing.length === 0) return <Words>{t(name, values)}</Words>;
  return <Words>{t('task.next.needs', { names: missing.map((fact) => t(`task.fact.${fact}`)).join(', ') })}</Words>;
}

function Blocked({ view: { notYet, blocker, conflicting } }) {
  const { t } = useInterface();
  const isUnknown = notYet?.missing.length > 0 || NOT_KNOWN.includes(blocker?.detail);
  return (
    <>
      <Message id="merge-blocked" tone={isUnknown ? 'unmeasured' : 'warning'}>{t('taskMerge.blocked')}</Message>
      {notYet && <NotYet notYet={notYet} />}
      {blocker && <Obstacle blocker={blocker} conflicting={conflicting} />}
    </>
  );
}

/** What the platform, or the branch on this computer, has against it. */
function Obstacle({ blocker, conflicting }) {
  const { t } = useInterface();
  return (
    <>
      <Why reason={blocker.reason} detail={blocker.detail} />
      <Way blocker={blocker} />
      {blocker.detail === 'merge-conflict' && (
        <>
          <Words strong>{t(conflicting?.length > 0 ? 'taskMerge.both' : 'taskMerge.both.unknown')}</Words>
          {conflicting?.map((file) => <Words key={file} small>{file}</Words>)}
        </>
      )}
    </>
  );
}

/** All that the press would write, and the button. */
function Ready({ view }) {
  const { t, session } = useInterface();
  const rows = view.preview.rows.map(({ what, before, after }) => ({ key: what, field: t(`taskMerge.what.${what}`), before, after }));
  return (
    <>
      <Message id="merge-free" tone="info">{t('taskMerge.free')}</Message>
      <WriteReview id="merge-review" title={t('taskMerge.changes')} columns={COLUMNS.map((one) => t(`taskMerge.column.${one}`))} rows={rows} note={t('taskMerge.as', { account: view.preview.account })} unknown={t('taskMerge.nothing')} blank={t('taskMerge.nothing')} />
      <Button id="merge" starts="taskMerge.merge" onPress={session.mergeWork}>{t('taskMerge.yes', { base: view.base })}</Button>
      <Words quiet small>{t('taskMerge.yes.see')}</Words>
    </>
  );
}

function Read({ view }) {
  const { t } = useInterface();
  return (
    <>
      <Words>{t('taskMerge.intro', { number: view.number, source: view.source, base: view.base })}</Words>
      <Words>{t('taskMerge.commit', { commit: view.head.slice(0, SHORT) })}</Words>
      {(view.notYet || view.blocker) && !view.held && <Blocked view={view} />}
      {view.preview && <Ready view={view} />}
      <Words strong>{t('taskMerge.where')}</Words>
      <Words>{view.targets.length > 0 ? t('taskMerge.targets', { branches: view.targets.join(', ') }) : t('taskMerge.targets.none')}</Words>
      <Words quiet>{t('taskMerge.main', { branch: view.mainBranch })}</Words>
      <Words quiet>{t(view.deletes ? 'taskMerge.branch.deleted' : 'taskMerge.branch.stays', { source: view.source })}</Words>
    </>
  );
}

export default function TaskMerge({ taskId }) {
  const { t, state, session } = useInterface();
  const panel = state.taskMerge?.id === taskId ? state.taskMerge : null;
  useEffect(() => { session.readMerge(taskId); }, [session, taskId, state.project?.path]);
  const view = panel?.view;
  return (
    <>
      <Answer answer={panel?.answer} />
      <Held writeId={view?.held} />
      {!view && <Loading title={t('taskMerge.reading')} />}
      {view?.state === 'read' && <Read view={view} />}
      {view?.state === 'merged' && <Message id="merge-done" tone="success">{t('taskMerge.done', { number: view.number, base: view.base, commit: view.commit.slice(0, SHORT) })}</Message>}
      {view?.state === 'failed' && <Message id="merge-error" tone="warning">{t(`error.${view.error}`)}</Message>}
      {view?.state === 'unread' && <><Message id="merge-unread" tone="unmeasured">{t('taskMerge.unread')}</Message><Why reason={view.reason} detail={view.detail} /></>}
      {STOPPED[view?.state] && <Message id="merge-stopped" tone="unmeasured">{t(STOPPED[view.state])}</Message>}
      {view && <Button id="read-merge" onPress={() => session.readMerge(taskId)}>{t('taskMerge.again')}</Button>}
    </>
  );
}
