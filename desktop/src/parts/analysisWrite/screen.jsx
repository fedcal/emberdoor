/** The page where an analysis is written by hand: one main button, three tabs, and what happened to the words (E-41 to E-45). */
import { visible } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { Button, Choice, Code, ExampleNote, Facts, Link, Message, OpenProject, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { Conditions } from './conditions.jsx';
import { lacksIn, TABS } from './fields.mjs';
import { TheText } from './text.jsx';
import { Touches } from './touches.jsx';

const backToTask = (session) => session.show('task');
/** The page of the paragraphs, on the same draft: there an open paragraph is finished, and two versions are joined. */
async function toParagraphs(session, id) {
  if (!await session.leaveForm()) return;
  await backToTask(session);
  await session.readAnalysis(id);
  await session.correctAnalysis();
}

/** What changed since the version that is being corrected, or null when nothing did. */
function changedWords(t, { changed }) {
  const all = Object.entries(changed).filter(([, count]) => count > 0).map(([what, count]) => t(`analysisWrite.changed.${what}`, { count }));
  return all.length > 0 ? t('analysisWrite.changed', { what: all.join(', ') }) : null;
}

/** What the main button does now, or why it cannot be pressed. */
function sayingOf(t, { view, dirty }) {
  if (view.isTyping || view.moved) return { why: t(view.moved ? 'analysisWrite.save.moved' : 'analysisWrite.typing') };
  if (Object.keys(view.held).some((field) => !dirty.includes(field))) return { why: t('analysisWrite.save.held') };
  if (view.at === null && dirty.length === 0) return { why: t(view.isNew ? 'analysisWrite.save.nothing' : 'analysis.save.nothing') };
  const lacks = lacksIn(view);
  const isWhole = lacks === 0 ? t('analysisWrite.save.whole') : t('analysisWrite.save.lacks', { count: lacks });
  return { say: view.isNew ? isWhole : [changedWords(t, view), lacks > 0 && isWhole].filter(Boolean).join(' ') };
}

const REFUSED = ['number-moved', 'other-version', 'apart', 'branch-in-use', 'branch-moved', 'same-files', 'no-main-branch', 'no-commit'];
function Refused({ refused: { reason, numbers, folder } }) {
  const { t } = useInterface();
  return <Message id="analysis-refused" role="group" labelledBy="analysis-refused-title" focusable tone="danger" body={<><Words id="analysis-refused-title" strong>{t('analysis.refused')}</Words><Words>{t(`analysis.refused.${REFUSED.includes(reason) ? reason : 'unnamed'}`, { numbers: numbers.join(', '), folder: visible(folder ?? '') })}</Words></>} />;
}

function Save({ now }) {
  const { t, session } = useInterface();
  const { view, refused } = now;
  const { say, why } = sayingOf(t, now);
  const save = async () => {
    const number = await session.saveForm();
    if (number === null) return;
    await backToTask(session);
    session.sayFormSaved(number);
  };
  return (
    <Section id="write-save" lead title={t('analysisWrite.next')}>
      {refused && <Refused refused={refused} />}
      <Words id="write-save-why">{why ?? say}</Words>
      <Words quiet small>{t('analysisWrite.save.stays')}</Words>
      <Row><Button id="save-form" primary starts="analysis.save" disabled={why !== undefined} onPress={save}>{refused ? t('analysisWrite.save.again') : view.number === null ? t('analysis.save') : t('analysisWrite.save', { number: view.number })}</Button></Row>
    </Section>
  );
}

/** What is typed is only in this window. It can be selected and copied where it is. */
function Lost({ lost }) {
  const { t, session } = useInterface();
  return <Message id="write-lost" role="alert" tone="danger" body={<><Words strong>{t('analysis.lost')}</Words><Words>{t(`error.${lost}`)}</Words><Words>{t('analysis.lost.explain')}</Words><Row><Button id="write-again" onPress={session.saveAgain}>{t('analysis.lost.again')}</Button></Row></>} />;
}

/** A version that arrived meanwhile, and what else stands between the person and a save. */
function Meanwhile({ now: { id, view: { moved, isTyping, isDamaged } } }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const go = (name, label) => <Row><Button id={name} onPress={() => toParagraphs(session, id)}>{t(label)}</Button></Row>;
  const isNewer = moved?.kind === 'newer';
  return (
    <>
      {isDamaged && <Message id="write-damaged" tone="warning">{t('analysis.damaged')}</Message>}
      {isNewer && <Message id="write-moved" tone="warning" body={<><Words strong>{t('analysis.moved', { number: moved.number, by: visible(moved.by), at: when(moved.at, language) })}</Words><Words>{t('analysisWrite.moved.explain')}</Words>{go('join-versions', 'analysisWrite.moved.join')}</>} />}
      {moved && !isNewer && <Message id="write-moved" tone="warning">{t(moved.kind === 'not-read' ? 'analysisWrite.moved.not-read' : `analysis.moved.${moved.kind}`)}</Message>}
      {isTyping && !isNewer && <Message id="write-typing" tone="info" body={<><Words>{t('analysisWrite.typing')}</Words>{go('finish-paragraph', 'analysisWrite.typing.go')}</>} />}
    </>
  );
}

function Beside({ where }) {
  const { t } = useInterface();
  return (
    <>
      <Section id="write-file" title={t('analysisWrite.file')}>
        <Words>{t('analysisWrite.file.explain')}</Words>
        <Facts pairs={[[t('analysisWrite.file.file'), <Code key="file">{where.file}</Code>], [t('analysisWrite.file.branch'), <Code key="branch">{where.branch}</Code>]]} />
        <Words>{t('analysisWrite.file.how')}</Words>
        <Words quiet small>{t('analysisWrite.file.tables')}</Words>
      </Section>
      <Section id="write-approved" title={t('analysisWrite.approved')}><Words>{t('analysisWrite.approved.explain')}</Words></Section>
    </>
  );
}

function Ending({ now: { view, lost, dirty } }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const leave = async () => { if (await session.leaveForm()) await backToTask(session); };
  const discard = async () => { if (await session.discardForm()) await backToTask(session); };
  return (
    <Stack space="close">
      {!lost && <Words quiet small>{view.at === null ? t('analysis.draft.none') : t('analysisWrite.draft.at', { at: when(view.at, language, 'exact') })}</Words>}
      <Row>
        <Link id="leave-form" onPress={leave}>{t('analysisWrite.leave')}</Link>
        {(view.at !== null || dirty.length > 0) && <Link id="discard-form" role="button" onPress={discard}>{t(view.isNew ? 'analysisWrite.discard' : 'analysis.discard')}</Link>}
      </Row>
    </Stack>
  );
}

const DRAWN = { text: TheText, conditions: Conditions, touches: Touches };
function Form({ now }) {
  const { t, session } = useInterface();
  const { tab, view, lost } = now;
  const Tab = DRAWN[tab];
  const tabs = <Choice inSight name="write-tabs" label={t('analysisWrite.tabs')} value={tab} options={TABS.map((value) => ({ value, text: t(`analysisWrite.tab.${value}`) }))} onChange={(value) => session.showInForm(value)} />;
  return (
    <>
      <Save now={now} />
      {lost && <Lost lost={lost} />}
      <Meanwhile now={now} />
      {tabs}
      {view.isNew ? <Tab now={now} toParagraphs={() => toParagraphs(session, now.id)} /> : <Panels><Panel as="main"><Tab now={now} toParagraphs={() => toParagraphs(session, now.id)} /></Panel><Panel as="side"><Beside where={view.where} /></Panel></Panels>}
      <Ending now={now} />
    </>
  );
}

export default function AnalysisWriteScreen() {
  const { t, session, state: { project, example, analysisWrite: now } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  const back = <Button id="leave-form" onPress={() => session.show(now ? 'task' : 'tasks')}>{t(now ? 'analysisWrite.leave' : 'task.leave')}</Button>;
  if (!now) return <Panels><Panel as="main"><PageState id="write-none" kind="empty" word={t('analysis.absent.word')} title={t('task.none')} actions={back}>{t('task.none.explain')}</PageState></Panel></Panels>;
  if (now.state === 'failed') return <PageState id="write-failed" kind="error" title={t('analysisWrite.failed')} actions={<><Button id="read-form" onPress={session.readForm}>{t('analysis.again')}</Button>{back}</>}>{t(`error.${now.error}`)}</PageState>;
  return now.view ? <Form now={now} /> : <PageState id="write-reading" kind="loading" title={t('analysis.opening')} />;
}
