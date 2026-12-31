import { useEffect } from 'react';
import { Button, Message } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { Asking } from './asking.jsx';
import { Following, Left, NotClosed, Over } from './following.jsx';

export default function AnalysisRunScreen({ taskId }) {
  const { t, session, state: { analysisRun: it } } = useInterface();
  useEffect(() => { session.readAnalysisRun(taskId); }, [session, taskId]);
  if (it?.id !== taskId || it.state === 'reading') return <PageState id="analysis-run-reading" kind="loading" title={t('analysisRun.reading')} />;
  const again = <Button id="analysis-run-again" starts="analysisRun.read" onPress={() => session.readAnalysisRun(taskId)}>{t('analysisRun.again')}</Button>;
  if (it.state === 'failed' && !it.run && !it.ask) return <PageState id="analysis-run-failed" kind="error" title={t('analysisRun.not-read')} actions={again}>{t(`error.${it.error}`)}</PageState>;
  const isGoing = ['going', 'finishing', 'not-known'].includes(it.run?.state);
  const isOpen = it.run?.state === 'not-closed';
  const isLeft = it.run?.state === 'left';
  const mayStart = !isGoing && !isOpen;
  return (
    <>
      {it.state === 'failed' && <Message tone="warning">{t('analysisRun.old')}</Message>}
      {isGoing && <Following it={it} />}
      {isOpen && <NotClosed run={it.run} again={again} />}
      {isLeft && <Left run={it.run} taskId={taskId} />}
      {mayStart && !isLeft && it.run && <Over it={it} />}
      {it.run?.isTextChanged && <Message id="run-text-changed" tone="warning">{t('analysisRun.text-changed')}</Message>}
      {mayStart && it.askError && <PageState id="analysis-ask-failed" kind="error" title={t('analysisRun.not-counted')} actions={again}>{t(`error.${it.askError}`)}</PageState>}
      {mayStart && !it.askError && (it.ask ? <Asking it={it} again={again} /> : <PageState id="analysis-counting" kind="loading" title={t('analysisRun.counting')} />)}
    </>
  );
}
