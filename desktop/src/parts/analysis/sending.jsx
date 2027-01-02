/** Who can see the analysis, and the versions that are only on this computer, sent one by one after a look at each. */
import { marksInDifference } from '../../core/tasks/byte-order-mark.mjs';
import { visible } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { Button, Code, Heading, Message, Row, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { WriteReview } from '../../ui/task-pieces.jsx';

const TONES = { done: 'success', refused: 'danger', 'not-sent': 'warning', unknown: 'unmeasured' };

function Refused({ reason, detail }) {
  const { t } = useInterface();
  return <Message id="analysis-not-ready" tone="warning" body={<><Words>{t(`task.write.reason.${reason}`)}</Words>{detail && <Words>{t(`task.write.detail.${detail}`)}</Words>}</>} />;
}

function Result({ result: { outcome, calls } }) {
  const { t } = useInterface();
  const { reason, detail } = calls?.at(-1) ?? {};
  const known = TONES[outcome] ? outcome : 'unknown';
  return <Message id="analysis-sent" role="status" tone={TONES[known]} body={<><Words strong>{t(`analysis.sent.${known}`)}</Words>{reason && <Words>{t(`task.write.reason.${reason}`)}</Words>}{detail && <Words>{t(`task.write.detail.${detail}`)}</Words>}</>} />;
}

/** All that would be sent, to the last character: the dialog has less room. The changed lines are as git gives them. */
function Preview({ answer: { preview, left } }) {
  const { t } = useInterface();
  const [{ before, after, more = [] }] = preview.calls;
  const said = more.filter(({ name }) => name !== 'files').map(({ name, value }) => ({ key: name, field: t(`analysis.send.${name}`), before: '', after: visible(value) }));
  const files = more.find(({ name }) => name === 'files');
  const { text, marks } = marksInDifference(files?.value ?? '');
  return (
    <>
      <WriteReview id="analysis-write" title={t('analysis.send.what')} what={t('analysis.send.where', { place: preview.change.place, account: preview.account })} columns={[t('analysis.send.field'), t('analysis.send.before'), t('analysis.send.after')]} blank={t('analysis.send.nothing')} unknown={t('analysis.not-known')}
        rows={[{ key: 'branch', field: t('analysis.send.branch', { branch: preview.change.target }), before: before ?? '', after }, ...said]} note={t(left > 1 ? 'analysis.send.left' : 'analysis.send.last', { left: left - 1 })} />
      {files && <><Heading level={4}>{t('analysis.send.files')}</Heading>{marks.map((mark) => <Words key={mark}>{t(`task.write.mark.${mark}`)}</Words>)}<Code framed>{text.split('\n').map(visible).join('\n')}</Code></>}
    </>
  );
}

function Review({ send: { answer, result } }) {
  const { t, session } = useInterface();
  const isReady = answer.state === 'ready' && !result;
  return (
    <Stack>
      <Heading level={3} id="analysis-send-title" focusable>{t('analysis.send.title')}</Heading>
      {result ? <Result result={result} /> : isReady ? <Preview answer={answer} /> : <Refused reason={answer.reason} detail={answer.detail} />}
      <Row>
        {isReady && <Button id="send-analysis" starts="analysis.send" onPress={session.sendAnalysis}>{t('analysis.send.do')}</Button>}
        <Button id="leave-sending" onPress={session.leaveSending}>{t('analysis.send.leave')}</Button>
      </Row>
    </Stack>
  );
}

/** How old it is, what this computer knows of the platform. `platform` is null when nobody else could have sent anything. */
export function AsOf({ platform }) {
  const { t, state: { settings: { language } } } = useInterface();
  if (!platform) return null;
  return <Words quiet small>{platform.fetched ? t('analysis.as-of', { at: when(platform.fetched, language) }) : t('analysis.as-of.not-known')}</Words>;
}

export function Sending({ data: { isLocal, unsent, platform } }) {
  const { t, session, state: { analysisSend } } = useInterface();
  if (analysisSend) return <Review send={analysisSend} />;
  if (isLocal) return <Message id="analysis-local" tone="neutral">{t('analysis.only-here')}</Message>;
  return (
    <>
      {unsent > 0 && (
        <Message id="analysis-unsent" tone="info" body={(
          <Stack space="tight">
            <Words strong>{t('analysis.unsent', { count: unsent })}</Words>
            <Words>{t('analysis.unsent.explain')}</Words>
            <Row><Button id="prepare-analysis" starts="analysis.prepare" onPress={session.prepareAnalysis}>{t('analysis.send.look')}</Button></Row>
          </Stack>
        )} />
      )}
      <AsOf platform={platform} />
    </>
  );
}
