/** Stopping, going back and opening again (screen E-29): the ways there are now, what each one does, and the review of what is written. */
import { useEffect } from 'react';
import { draftFor, NEEDS_REASON, referenceTo, writesState } from '../../core/tasks/back.mjs';
import { hasPage, PLATFORMS } from '../../core/tasks/page.mjs';
import { visibleText } from '../../core/tasks/suspect-text.mjs';
import { Button, Choice, Disclosure, Facts, Field, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState, WriteReview } from '../../ui/task-pieces.jsx';

/** For these the way back is the first thing on the panel, and what else can be done comes after it. */
const MAIN = Object.freeze(['resume', 'restart']);
const NEW_TASK = Object.freeze(['reopen', 'revert']);
const MATCHED = Object.freeze(['no-map', 'shared']);
const COLUMNS = Object.freeze(['what', 'before', 'after']);

const platformOf = (task) => PLATFORMS[task.source.provider] ?? null;

/** What a way does, before anything is pressed. A task that is only here has no platform to say something of. */
function Happens({ one, task }) {
  const { t } = useInterface();
  const { way, from, to } = one;
  const moves = to && t(from ? 'taskBack.moves' : 'taskBack.moves.none', { from, to });
  const there = !writesState(way) ? t(`taskBack.${way}.there`) : NEEDS_REASON.includes(way) ? t('taskBack.moves.reason', { moves }) : moves;
  const platform = platformOf(task);
  return (
    <Section bare level={3} id="back-happens" title={t('taskBack.happens')}>
      <Facts pairs={[
        [t('taskBack.to.branch'), t(`taskBack.${way}.branch`)], [t('taskBack.to.version'), t(`taskBack.${way}.version`)],
        ...(platform ? [[t('taskBack.to.there', { platform }), there]] : []), [t('taskBack.to.undo'), t(`taskBack.${way}.undo`)],
      ]} />
    </Section>
  );
}

function Reason({ page: { reason, problem }, way, task }) {
  const { t, session } = useInterface();
  const hint = NEW_TASK.includes(way) ? t('taskBack.reason.new') : t('taskBack.reason.hint', { platform: platformOf(task) });
  return <Field name="back-reason" required lines={2} label={t('taskBack.reason')} hint={hint} problem={problem ? t(`taskBack.reason.${problem}`) : undefined} value={reason} onChange={session.writeBackReason} />;
}

/** The page of a new task, begun with the words of this one. What somebody had begun to write there is never taken away. */
function NewTask({ way, task, page }) {
  const { t, session, state: { taskCreate } } = useInterface();
  const isBusy = Object.values(taskCreate?.draft ?? {}).some((text) => text.trim() !== '');
  const go = () => session.show('taskCreate');
  if (isBusy) return <><Message id="back-busy" tone="warning">{t('taskBack.write.busy')}</Message><Row><Button id="back-go" onPress={go}>{t('taskBack.write.go')}</Button></Row></>;
  const write = () => {
    if (!session.checkBackReason()) return;
    const title = task.fields.title.read ?? task.key;
    const says = `taskBack.${way === 'revert' ? 'takes-out' : 'follows'}`;
    const words = { title: way === 'revert' ? t('taskBack.takes-out.title', { title }) : title, follows: t(says, { key: referenceTo(task) }) };
    session.beginTask();
    for (const [name, text] of Object.entries(draftFor(words, page.reason))) session.typeCreate(name, text);
    go();
  };
  return <Row><Button id="back-write" onPress={write}>{t('taskBack.write')}</Button><Words quiet small>{t('taskBack.write.see')}</Words></Row>;
}

function Press({ way, task, page }) {
  const { t, session } = useInterface();
  if (NEW_TASK.includes(way)) return <NewTask way={way} task={task} page={page} />;
  // Taking a yes back has its own reason, its own question and its own file, all on the panel of the approval.
  if (way === 'analysis') return <Row><Button id="back-analysis" onPress={() => session.askWithdrawal(true)}>{t('taskBack.analysis.do')}</Button></Row>;
  return <Row><Button id={`back-${way}`} starts="taskBack.prepare" onPress={() => session.prepareBack(way)}>{t(`taskBack.${way}`)}</Button><Words quiet small>{t('taskBack.see')}</Words></Row>;
}

/** The ways to choose from, and under them what the chosen one does. */
function Ways({ all, task, page }) {
  const { t, session } = useInterface();
  if (all.length === 0) return null;
  const one = all.find(({ way }) => way === page.way) ?? all[0];
  const { way } = one;
  const values = { key: task.key };
  const nameOf = (each) => `${t(`taskBack.${each}`)}. ${t(`taskBack.${each}.say`, values)}`;
  return (
    <Stack>
      {all.length > 1
        ? <Choice inSight name="back-way" label={t('taskBack.ways')} value={way} options={all.map((each) => ({ value: each.way, text: nameOf(each.way) }))} onChange={session.chooseBack} />
        : <><Words strong>{t(`taskBack.${way}`)}</Words><Words>{t(`taskBack.${way}.say`, values)}</Words></>}
      <Happens one={one} task={task} />
      {way !== 'analysis' && <Reason page={page} way={way} task={task} />}
      <Press way={way} task={task} page={page} />
    </Stack>
  );
}

/** The way out of a stop, with the state that the platform will have. */
function Main({ one: { way, from, to }, task, page }) {
  const { t } = useInterface();
  return <Stack><Words>{t(`taskBack.${way}.say`)}</Words><Words>{t(from ? 'taskBack.moves' : 'taskBack.moves.none', { from, to })}</Words><Press way={way} task={task} page={page} /></Stack>;
}

function Left({ version }) {
  const { t } = useInterface();
  const analysis = version === null ? t('taskBack.left.analysis.none') : t('taskBack.left.analysis.say', { version });
  return <Section bare level={3} id="back-left" title={t('taskBack.left')}><Facts pairs={[[t('taskBack.left.branch'), t('taskBack.left.branch.say')], [t('taskBack.left.analysis'), analysis]]} /></Section>;
}

/** What cannot be done now: one line for each reason, with the ways that it holds back. */
function Cannot({ all }) {
  const { t, session, parts } = useInterface();
  if (all.length === 0) return null;
  const reasons = [...new Set(all.map(({ why }) => why))];
  const items = reasons.map((why) => ({ key: why, content: <Words>{`${all.filter((one) => one.why === why).map(({ way }) => t(way === 'previous' ? 'taskBack.previous' : `taskBack.${way}`)).join(', ')}: ${t(`taskBack.why.${why}`)}`}</Words> }));
  return (
    <Section bare level={3} id="back-cannot" title={t('taskBack.cannot')}>
      <List kind="bullets" items={items} />
      {reasons.includes('stands') && <Row><Button id="back-withdraw" onPress={() => session.askWithdrawal(true)}>{t('taskBack.withdraw')}</Button></Row>}
      {reasons.some((why) => MATCHED.includes(why)) && hasPage(parts, 'taskStates') && <Row><Button id="back-match" onPress={() => session.show('taskStates')}>{t('taskBack.match')}</Button></Row>}
    </Section>
  );
}

/** Why something was not written, in the words of the one path for writing. */
function Answer({ answer }) {
  const { t, session } = useInterface();
  if (!answer || ['done', 'cancelled', 'stale'].includes(answer.outcome)) return null;
  if (answer.outcome === 'unknown') return <><Message id="back-unknown" tone="unmeasured">{t('taskBack.outcome.unknown')}</Message><Row><Button id="back-look" onPress={() => session.moveTo('panel-taskSync')}>{t('taskBack.outcome.look')}</Button></Row></>;
  return (
    <>
      {answer.done.length === 0 && <Message id="back-refused" tone="warning">{t('taskBack.outcome.refused')}</Message>}
      {answer.reason && <Words>{t(`task.write.reason.${answer.reason}`)}</Words>}
      {answer.detail && <Words quiet>{t(`task.write.detail.${answer.detail}`)}</Words>}
    </>
  );
}

function Half({ half: { why }, task }) {
  const { t, session } = useInterface();
  return (
    <Stack>
      <Message id="back-half" tone="warning">{t('taskBack.half', { platform: platformOf(task) })}</Message>
      <Words>{t('taskBack.half.reason', { why: visibleText(why) })}</Words>
      <Row><Button id="back-rest" starts="taskBack.prepare" onPress={() => session.prepareBack('rest')}>{t('taskBack.half.rest')}</Button><Button id="back-leave" starts="taskBack.leave" onPress={session.leaveBackHalf}>{t('taskBack.half.leave')}</Button></Row>
    </Stack>
  );
}

/** All that is written, to the last character. The system asks once more for each thing. */
function Review({ review: { way, rows, account } }) {
  const { t, session } = useInterface();
  return (
    <Stack>
      <WriteReview id="back-review" title={t(`taskBack.review.${way}`)} columns={COLUMNS.map((one) => t(`taskBack.column.${one}`))} rows={rows.map(({ what, before, after }) => ({ key: what, field: t(`taskBack.what.${what}`), before, after }))}
        note={t('taskBack.review.note', { account })} unknown={t('taskBack.unknown')} blank={t('taskBack.nothing')} />
      {way === 'cancel' && <Message tone="warning">{t('taskBack.review.cancel.lost')}</Message>}
      <Row><Button id="back-yes" danger={way === 'cancel'} starts="taskBack.send" onPress={session.sendBack}>{t(way === 'rest' ? 'taskBack.review.yes.rest' : `taskBack.${way}`)}</Button><Button id="back-no" onPress={session.dropBackReview}>{t('taskBack.review.no')}</Button></Row>
    </Stack>
  );
}

function Choosing({ page, task }) {
  const { t } = useInterface();
  const { view: { unsure, can, cannot, step, version, stale } } = page;
  if (unsure) return <PageState id="back-unsure" kind="unknown" title={t('taskBack.unsure')}>{t(`taskBack.unsure.${unsure}`)}</PageState>;
  const main = can.find(({ way }) => MAIN.includes(way));
  const others = can.filter((one) => one !== main);
  const isHalted = ['stopped', 'cancelled'].includes(step);
  const old = stale && <Message id="back-stale" tone="warning">{t('taskBack.stale')}</Message>;
  const all = <Stack>{!isHalted && <Words>{t('taskBack.lead')}</Words>}<Ways all={others} task={task} page={page} /><Cannot all={cannot} /></Stack>;
  if (!isHalted) return <Stack>{old}<Disclosure id="back-ways" title={t('taskBack.open')}>{all}</Disclosure></Stack>;
  return <Stack>{old}{main && <Main one={main} task={task} page={page} />}{main && others.length > 0 && <Words strong>{t('taskBack.or')}</Words>}{all}<Left version={version} /></Stack>;
}

export default function TaskBack({ taskId }) {
  const { t, session, state: { taskBack, task: open } } = useInterface();
  // `open` is a new object each time that the page has read the task again.
  useEffect(() => { session.readBack(taskId); }, [session, taskId, open]);
  const page = taskBack?.id === taskId ? taskBack : null;
  if (!page?.view || open?.state !== 'read') return <PageState id="back-reading" kind="loading" title={t('taskBack.reading')} />;
  const { view, review, answer } = page;
  if (view.state === 'gone') return <PageState id="back-gone" kind="unknown" title={t('taskBack.gone')} />;
  if (view.state === 'failed') return <PageState id="back-failed" kind="error" title={t('taskBack.failed')} actions={<Button id="read-back" onPress={() => session.readBack(taskId)}>{t('taskBack.again')}</Button>}>{t(`error.${view.error}`)}</PageState>;
  return (
    <Stack>
      <Answer answer={answer} />
      {review ? <Review review={review} /> : view.half ? <Half half={view.half} task={open.task} /> : <Choosing page={page} task={open.task} />}
    </Stack>
  );
}
