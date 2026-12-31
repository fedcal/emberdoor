/** An analysis that is there, as a document: what it lacks, the summary, its versions, its text, and who else can see it (E-13). */
import { visible } from '../../core/plain.mjs';
import { SECTIONS } from '../../core/tasks/analysis.mjs';
import { when } from '../../core/when.mjs';
import { DocumentPage } from '../../ui/document.jsx';
import { Badge, Button, Choice, Code, Disclosure, Facts, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { LongText, PageState } from '../../ui/task-pieces.jsx';
import { Complete, WriteButton } from './by-hand.jsx';
import { placeOf } from './part.mjs';
import { Sending } from './sending.jsx';

/** Past this many the versions are a list to open, and not side by side. */
const IN_SIGHT = 7;

/** A gap is `what:which`, where `which` is a part, the number of a condition, or a line with the sign that is on it. */
function gapOf(t, language, gap) {
  const [what, which, sign] = gap.split(':');
  const part = SECTIONS.find(({ id }) => id === which);
  return t(`analysis.gap.${what}`, { which: part ? part.title[language] : which, sign });
}

const canWrite = ({ number, last, relation, isWhole }) => number === last && relation !== 'apart' && isWhole;

function Lacking({ data }) {
  const { t } = useInterface();
  const { missing, open, language } = data;
  if (missing.length === 0) return null;
  return <Message id="analysis-missing" tone="danger" body={<><Words strong>{t('analysis.missing')}</Words><List kind="bullets" items={missing.map((gap) => ({ key: gap, content: <Words>{gapOf(t, language, gap)}</Words> }))} />{canWrite(data) && <Complete missing={missing} open={open} />}</>} />;
}

const stateOf = ({ number, last, missing, isWhole }) => (number < last ? ['neutral', 'old'] : !isWhole ? ['unmeasured', 'not-measured'] : missing.length > 0 ? ['danger', 'lacking'] : ['warning', 'to-read']);

function Touches({ touches }) {
  const { t } = useInterface();
  if (!touches) return <Words>{t('analysis.not-known')}</Words>;
  const { problem, unknown, count, doubts } = touches;
  return <><Words>{t(problem ? 'analysis.touches.none' : 'analysis.touches.count', { unknown, count })}</Words>{doubts.length > 0 && <Words>{t('analysis.touches.doubts', { areas: doubts.join(', ') })}</Words>}</>;
}

/** The first words of three parts, and what is asked of the person. What the document does not say is said to be unknown. */
function Brief({ data }) {
  const { t } = useInterface();
  const { brief, open, touches, isWhole } = data;
  const [tone, word] = stateOf(data);
  const words = (id) => <LongText id={`analysis-brief-${id}`} text={brief[id] === null ? null : visible(brief[id])} more={t('analysis.more')} less={t('analysis.less')} unknown={t('analysis.not-said')} />;
  const asked = !isWhole ? <Words>{t('analysis.not-known')}</Words> : open.length === 0 ? <Words>{t('analysis.open.none')}</Words>
    : <><Words strong>{t('analysis.open', { count: open.length })}</Words><List kind="bullets" items={open.map((question, i) => ({ key: i, content: <Words>{visible(question)}</Words> }))} /></>;
  return (
    <Section bare level={3} id="analysis-brief" title={t('analysis.brief')} badge={<Badge tone={tone} data={{ analysis: word }}>{t(`analysis.is.${word}`)}</Badge>}>
      <Facts pairs={[[t('analysis.brief.outcome'), words('outcome')], [t('analysis.brief.estimate'), words('estimate')], [t('analysis.brief.open'), asked], [t('analysis.brief.unknown'), words('unknown')], [t('analysis.brief.touches'), <Touches key="touches" touches={touches} />]]} />
      {canWrite(data) && touches?.unknown > 0 && <Row><WriteButton id="answer-touches" tab="touches">{t('analysis.write.answer')}</WriteButton></Row>}
    </Section>
  );
}

function Versions({ data: { number, last, versions, writers, file } }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const { by, at, commit } = versions[number - 1];
  const nameOf = (name) => (name === null ? t('analysis.not-known') : visible(name));
  return (
    <Section bare level={3} focusable id="analysis-version" title={t('analysis.version', { number })}>
      {last > 1 && <Choice inSight={last <= IN_SIGHT} name="analysis-versions" label={t('analysis.versions')} value={String(number)} options={versions.map((one) => ({ value: String(one.number), text: t('analysis.version', { number: one.number }) }))} onChange={(value) => session.showAnalysisVersion(Number(value))} />}
      <Words quiet>{t('analysis.version.by', { by: visible(by), at: when(at, language), commit })}</Words>
      <Code>{file}</Code>
      {number < last && <Message id="analysis-old" tone="neutral">{t('analysis.version.old', { last })}</Message>}
      {writers.length > 0 && <Disclosure id="analysis-writers" title={t('analysis.writers')}><Facts pairs={writers.map(({ title, names }) => [title, names.map(nameOf).join(', ')])} /></Disclosure>}
    </Section>
  );
}

const WHY_PLAIN = ['heavy', 'not-shown-whole'];
function Text({ data: { page, file } }) {
  const { t, session } = useInterface();
  if (page.state === 'empty') return <PageState id="analysis-empty" kind="empty" word={t('analysis.absent.word')} title={t('analysis.empty')}>{t('analysis.empty.explain')}</PageState>;
  if (page.state === 'refused') return <PageState id="analysis-refused-text" kind="error" title={t('analysis.version.not-read')}>{t('analysis.state.not-utf8')}</PageState>;
  if (page.state === 'plain') return <><Message id="analysis-plain" tone="warning" body={<><Words strong>{t('analysis.plain')}</Words><Words>{t(`analysis.plain.${WHY_PLAIN.includes(page.reason) ? page.reason : 'unnamed'}`)}</Words>{page.hasMark && <Words>{t('task.write.mark.there')}</Words>}</>} /><Code framed>{page.text}</Code></>;
  return <DocumentPage page={page} name={file} placeOf={placeOf} onFollow={session.followInAnalysis} onHeading={session.moveInAnalysis} />;
}

/** Only the last version is corrected. A document that is not laid out has no paragraphs to choose from. */
function Correct({ data: { number, last, page, draft, relation } }) {
  const { t, session } = useInterface();
  if (number < last) return null;
  if (relation === 'apart') return <Message id="analysis-apart" tone="warning">{t('analysis.apart')}</Message>;
  if (page.state !== 'read') return <Words quiet>{t('analysis.correct.not-here')}</Words>;
  return (
    <Stack space="tight">
      {draft.state === 'found' && <Words>{t('analysis.draft.there')}</Words>}
      <Row>
        <Button id="correct-analysis" starts="analysis.edit" onPress={session.correctAnalysis}>{t(draft.state === 'found' ? 'analysis.go-on' : 'analysis.correct')}</Button>
        <WriteButton id="write-analysis" tab="conditions">{t('analysis.write.correct')}</WriteButton>
      </Row>
    </Stack>
  );
}

export function Found({ data }) {
  return (
    <Stack>
      <Lacking data={data} />
      <Sending data={data} />
      <Brief data={data} />
      <Versions data={data} />
      <Correct data={data} />
      <Text data={data} />
    </Stack>
  );
}
