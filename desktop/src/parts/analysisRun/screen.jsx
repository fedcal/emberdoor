import { useEffect } from 'react';
import { Button, Message } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { Asking } from './asking.jsx';
import { Following, Over } from './following.jsx';

export default function AnalysisRunScreen({ taskId }) {
  const { t, session, state: { analysisRun: it } } = useInterface();
  useEffect(() => { session.readAnalysisRun(taskId); }, [session, taskId]);
  if (it?.id !== taskId || it.state === 'reading') return <PageState id="analysis-run-reading" kind="loading" title={t('analysisRun.reading')} />;
  const again = <Button id="analysis-run-again" starts="analysisRun.read" onPress={() => session.readAnalysisRun(taskId)}>{t('analysisRun.again')}</Button>;
  if (it.state === 'failed' && !it.run && !it.ask) return <PageState id="analysis-run-failed" kind="error" title={t('analysisRun.not-read')} actions={again}>{t(`error.${it.error}`)}</PageState>;
  const isGoing = ['going', 'finishing', 'not-known'].includes(it.run?.state);
  return (
    <>
      {it.state === 'failed' && <Message tone="warning">{t('analysisRun.old')}</Message>}
      {isGoing && <Following it={it} />}
      {!isGoing && it.run && <Over it={it} />}
      {!isGoing && it.askError && <PageState id="analysis-ask-failed" kind="error" title={t('analysisRun.not-counted')} actions={again}>{t(`error.${it.askError}`)}</PageState>}
      {!isGoing && !it.askError && (it.ask ? <Asking it={it} again={again} /> : <PageState id="analysis-counting" kind="loading" title={t('analysisRun.counting')} />)}
    </>
  );
}
