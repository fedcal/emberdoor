import { useEffect } from 'react';
import { Button, Message, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const SHORT = 8;
const STOPPED = Object.freeze({ gone: 'taskMerge.gone', 'not-github': 'taskMerge.not-github', 'no-pull': 'taskMerge.no-pull', 'many-pulls': 'taskMerge.many-pulls' });

/** Why something was not read or merged, in the words of the one path for writing. */
function Why({ reason, detail }) {
  const { t } = useInterface();
  if (detail === 'moved-since-result') return <Words>{t('taskMerge.moved-since-result')}</Words>;
  if (!reason) return null;
  return <><Words>{t(`task.write.reason.${reason}`)}</Words>{detail && <Words quiet>{t(`task.write.detail.${detail}`)}</Words>}</>;
}

/** What the last press came to. Only what was read back from the platform is said to be merged. */
function Answer({ answer }) {
  const { t, session } = useInterface();
  if (!answer || ['cancelled', 'stale'].includes(answer.outcome)) return null;
  if (answer.outcome === 'done') return <Message id="merge-done" tone="success">{t('taskMerge.done', { base: answer.base, commit: answer.head.slice(0, SHORT) })}</Message>;
  if (answer.outcome === 'unknown') {
    return (
      <>
        <Message id="merge-unknown" tone="unmeasured">{t('taskMerge.unknown')}</Message>
        {answer.writeId && <Button id="look-merge" onPress={() => session.lookMerge(answer.writeId)}>{t('taskMerge.look')}</Button>}
      </>
    );
  }
  return (
    <>
      <Message id="merge-refused" tone="warning">{t('taskMerge.refused')}</Message>
      <Why reason={answer.reason} detail={answer.detail} />
      {answer.writeId && <Button id="look-merge" onPress={() => session.lookMerge(answer.writeId)}>{t('taskMerge.look')}</Button>}
    </>
  );
}

/** The one thing to do about what stands in the way, when the app can take the person there. */
function Way({ blocker }) {
  const { t, session } = useInterface();
  if (!['moved-since-result', 'moved-head', 'checks-red'].includes(blocker.detail)) return null;
  return <Button id="merge-result" onPress={() => session.moveTo('panel-result')}>{t('taskMerge.result')}</Button>;
}

function Read({ view }) {
  const { t, session } = useInterface();
  const commit = view.head.slice(0, SHORT);
  return (
    <>
      <Words>{t('taskMerge.intro', { number: view.number, source: view.source, base: view.base })}</Words>
      <Words>{t('taskMerge.commit', { commit })}</Words>
      {!view.read && <Message id="merge-not-read" tone="unmeasured">{t('taskMerge.not-read')}</Message>}
      {view.blocker
        ? <Message id="merge-blocked" tone={view.blocker.detail === 'not-computed' || view.blocker.detail === 'checks-not-known' ? 'unmeasured' : 'warning'}>{t('taskMerge.blocked')}</Message>
        : <Message id="merge-free" tone="info">{t('taskMerge.free')}</Message>}
      {view.blocker && <><Why reason={view.blocker.reason} detail={view.blocker.detail} /><Way blocker={view.blocker} /></>}
      {view.blocker?.detail === 'merge-conflict' && (
        <>
          <Words strong>{t(view.conflicting?.length > 0 ? 'taskMerge.both' : 'taskMerge.both.unknown')}</Words>
          {view.conflicting?.map((file) => <Words key={file} small>{file}</Words>)}
        </>
      )}
      <Words strong>{t('taskMerge.where')}</Words>
      <Words>{view.targets.length > 0 ? t('taskMerge.targets', { branches: view.targets.join(', ') }) : t('taskMerge.targets.none')}</Words>
      <Words quiet>{t('taskMerge.main', { branch: view.mainBranch })}</Words>
      <Words quiet>{t(view.deletes ? 'taskMerge.branch.deleted' : 'taskMerge.branch.stays', { source: view.source })}</Words>
      {!view.blocker && (
        <>
          <Button id="merge" starts="taskMerge.merge" onPress={session.mergeWork}>{t('taskMerge.yes', { base: view.base })}</Button>
          <Words quiet small>{t('taskMerge.yes.see')}</Words>
        </>
      )}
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
      {!view && <Words quiet>{t('taskMerge.reading')}</Words>}
      {view?.state === 'read' && <Read view={view} />}
      {view?.state === 'failed' && <Message id="merge-error" tone="warning">{t(`error.${view.error}`)}</Message>}
      {view?.state === 'unread' && <><Message id="merge-unread" tone="unmeasured">{t('taskMerge.unread')}</Message><Why reason={view.reason} detail={view.detail} /></>}
      {STOPPED[view?.state] && <Message id="merge-stopped" tone="unmeasured">{t(STOPPED[view.state])}</Message>}
      {view && <Button id="read-merge" onPress={() => session.readMerge(taskId)}>{t('taskMerge.again')}</Button>}
    </>
  );
}
