/** The analysis of the open task: the document that is read (E-13), or the same one being corrected (E-14). */
import { useEffect } from 'react';
import { Button, Code, Message, Row, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { ByHand } from './by-hand.jsx';
import { Correcting } from './correcting.jsx';
import { Found } from './reading.jsx';
import { AsOf } from './sending.jsx';

const again = (session, id, t) => <Button id="read-analysis" starts="analysis.read" onPress={() => session.readAnalysis(id)}>{t('analysis.again')}</Button>;

/** Nothing to read. A draft can be there all the same, when the branch was taken away in the meantime. */
function Absent({ data: { where, draft, platform }, id }) {
  const { t, session } = useInterface();
  return (
    <Stack>
      <PageState id="analysis-absent" kind="empty" word={t('analysis.absent.word')} title={t(platform ? 'analysis.absent.here' : 'analysis.absent')} actions={again(session, id, t)}>
        <Stack space="tight">
          <AsOf platform={platform} />
          <Words>{t('analysis.absent.explain')}</Words>
          <Code>{where.branch}</Code>
          {where.files.map((file) => <Code key={file}>{file}</Code>)}
        </Stack>
      </PageState>
      {(draft.progress || draft.state !== 'found') && <ByHand draft={draft} />}
      {draft.state === 'found' && !draft.progress && <Message id="analysis-orphan" tone="warning" body={<><Words>{t('analysis.orphan')}</Words><Row><Button id="correct-analysis" starts="analysis.edit" onPress={session.correctAnalysis}>{t('analysis.go-on')}</Button></Row></>} />}
    </Stack>
  );
}

const WHY = ['no-repository', 'no-git', 'git-silent', 'two-languages', 'other-name', 'not-a-file', 'too-large', 'not-utf8', 'history-not-read'];

export default function AnalysisScreen({ taskId }) {
  const { t, session, state: { analysis, analysisEdit } } = useInterface();
  useEffect(() => { session.readAnalysis(taskId); }, [session, taskId]);
  if (!analysis || analysis.id !== taskId || analysis.state === 'reading') return <PageState id="analysis-reading" kind="loading" title={t('analysis.reading')} />;
  if (analysisEdit?.id === taskId) return <Correcting edit={analysisEdit} />;
  if (analysis.state === 'failed') return <PageState id="analysis-failed" kind="error" title={t('analysis.failed')} kept={t('analysis.untouched')} actions={again(session, taskId, t)}>{t(`error.${analysis.error}`)}</PageState>;
  const { data } = analysis;
  if (data.state === 'found') return <Found data={data} />;
  if (data.state === 'absent') return <Absent data={data} id={taskId} />;
  return <PageState id="analysis-failed" kind="error" title={t('analysis.failed')} kept={t('analysis.untouched')} actions={again(session, taskId, t)}>{t(`analysis.state.${WHY.includes(data.state) ? data.state : 'unnamed'}`)}</PageState>;
}
