/** The answer to the analysis of the open task: a yes to one version (E-16), a yes that is there, or one that no longer counts (E-17). */
import { useEffect } from 'react';
import { visible } from '../../core/plain.mjs';
import { Button, Message, Row, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { Asking } from './asking.jsx';
import { Given, Lapsed, Refusal } from './given.jsx';
import { OWN_REASONS } from './words.mjs';

const again = (session, id, t) => <Button id="read-approval" starts="analysisApproval.read" onPress={() => session.readApproval(id)}>{t('analysisApproval.again')}</Button>;

/** Why nothing was written, in the words of this page or of the one path for writing. */
function Reason({ answer: { reason, detail, folder } }) {
  const { t } = useInterface();
  return <><Words>{t(OWN_REASONS.includes(reason) ? `analysisApproval.stop.${reason}` : `task.write.reason.${reason}`, { folder: visible(folder ?? '') })}</Words>{detail && <Words quiet>{t(`task.write.detail.${detail}`)}</Words>}</>;
}

/** What nobody knows: whether the last thing that was sent for this task arrived. It is looked for, and never sent twice. */
function Unknown() {
  const { t, session } = useInterface();
  return (
    <Message id="approval-unknown" tone="unmeasured" body={<><Words strong>{t('analysisApproval.unknown')}</Words><Words>{t('analysisApproval.unknown.explain')}</Words><Row><Button id="look-approval" starts="analysisApproval.finish" onPress={session.finishApproval}>{t('analysisApproval.unknown.look')}</Button></Row></>} />
  );
}

/** What takes a yes away went from the platform, and is known here. Nothing counts until it is there again, and that is one press. */
function Gone({ data: { branch, isUnknown } }) {
  const { t, session } = useInterface();
  return (
    <Message id="approval-gone" tone="warning" body={<><Words strong>{t('analysisApproval.gone')}</Words><Words>{t('analysisApproval.gone.explain', { branch })}</Words><Words>{t('analysisApproval.gone.how')}</Words>{!isUnknown && <Row><Button id="restore-answers" starts="analysisApproval.restore" onPress={session.restoreAnswers}>{t('analysisApproval.gone.do')}</Button></Row>}</>} />
  );
}

/** The platform has no analysis any more. The app sends nothing back: that is for whoever took it away, or for somebody with git. */
function AnalysisGone() {
  const { t } = useInterface();
  return <Message id="approval-analysis-gone" tone="warning" body={<><Words strong>{t('analysisApproval.stop.analysis-gone')}</Words><Words>{t('analysisApproval.analysis-gone.explain')}</Words><Words>{t('analysisApproval.analysis-gone.how')}</Words></>} />;
}

/** A withdrawal that holds the app here, and that the others do not see. */
function Waiting({ data: { waits, isUnknown, isLocal }, answer }) {
  const { t, session } = useInterface();
  return (
    <Message id="approval-waits" tone="warning" body={(
      <>
        <Words strong>{t('analysisApproval.waits')}</Words>
        <Words>{t(isLocal ? 'analysisApproval.waits.local' : 'analysisApproval.waits.explain')}</Words>
        <Words>{t('analysisApproval.reason.was', { reason: visible(waits.reason) })}</Words>
        {answer?.outcome === 'waits' && <Reason answer={answer} />}
        {!isUnknown && <Row><Button id="write-withdrawal" starts="analysisApproval.finish" onPress={session.finishApproval}>{t('analysisApproval.waits.write')}</Button><Button id="drop-withdrawal" starts="analysisApproval.drop" onPress={session.dropWithdrawal}>{t('analysisApproval.waits.drop')}</Button></Row>}
      </>
    )} />
  );
}

function Answer({ data, answer }) {
  const { last, lapsed, isRead } = data;
  if (last?.answer === 'yes' && !lapsed) return <Given data={data} />;
  return <>{last?.answer === 'no' && !lapsed && <Refusal data={data} />}{lapsed && <Lapsed data={data} />}{(isRead || data.canWithdraw) && <Asking data={data} answer={answer} />}</>;
}

/** When these are why the answers cannot be judged, the network is of no help. */
const NO_AUTHOR = ['no-author', 'author-not-read'];

export default function ApprovalScreen({ taskId }) {
  const { t, session, state: { analysisApproval: page } } = useInterface();
  useEffect(() => { session.readApproval(taskId); }, [session, taskId]);
  if (!page || page.id !== taskId || page.state === 'reading') return <PageState id="approval-reading" kind="loading" title={t('analysisApproval.reading')} />;
  if (page.state === 'failed') return <PageState id="approval-failed" kind="error" title={t('analysisApproval.failed')} kept={t('analysisApproval.untouched')} actions={again(session, taskId, t)}>{t(`error.${page.error}`)}</PageState>;
  const { data, answer } = page;
  if (data.state === 'absent') return <PageState id="approval-nothing" kind="empty" title={t('analysisApproval.nothing')}>{t('analysisApproval.nothing.explain')}</PageState>;
  if (data.state !== 'found') return <PageState id="approval-failed" kind="error" title={t('analysisApproval.stop.analysis-not-read')} kept={t('analysisApproval.untouched')} actions={again(session, taskId, t)} />;
  return (
    <Stack>
      {answer?.outcome === 'refused' && <Message id="approval-refused" tone="warning" body={<><Words strong>{t('analysisApproval.refused')}</Words><Reason answer={answer} /></>} />}
      {page.hearing && <Message id={`approval-${page.hearing}`} tone={page.hearing === 'silent' ? 'unmeasured' : 'neutral'}>{t(`analysisApproval.${page.hearing}`)}</Message>}
      {data.isUnknown && <Unknown />}
      {data.lost === 'answers-gone' && <Gone data={data} />}
      {data.lost === 'analysis-gone' && <AnalysisGone />}
      {data.waits && <Waiting data={data} answer={answer} />}
      {!data.isRead && <PageState id="approval-unread" kind="unknown" title={t('analysisApproval.stop.approvals-not-read')} actions={again(session, taskId, t)}>{data.waits ? null : data.unclear.length > 0 ? t('analysisApproval.unclear', { names: data.unclear.map(visible).join(', '), folder: data.folder }) : t(NO_AUTHOR.includes(data.right.reason) ? `analysisApproval.stop.${data.right.reason}` : 'analysisApproval.unread.explain')}</PageState>}
      {data.notValid > 0 && <Message id="approval-not-valid" tone="neutral">{t('analysisApproval.not-valid', { count: data.notValid })}</Message>}
      {data.strange.length > 0 && <Message id="approval-strange" tone="neutral">{t('analysisApproval.strange', { names: data.strange.map(visible).join(', '), folder: data.folder })}</Message>}
      <Answer data={data} answer={answer} />
    </Stack>
  );
}
