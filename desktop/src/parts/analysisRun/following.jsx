import { rowsOf } from '../../core/engine/analysis-run.mjs';
import { emptyRoom, seen } from '../../core/engine/room.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Question } from '../../ui/question.jsx';
import { Line, Progress } from '../../ui/task-pieces.jsx';
import { useNames } from './names.jsx';

const TONES = { completed: 'success', working: 'info', service: 'info', asking: 'warning', failed: 'danger', interrupted: 'danger', 'not-known': 'unmeasured' };

function Workers({ rows }) {
  const { t } = useInterface();
  const nameOf = useNames();
  return (
    <Section id="run-workers" level={3} title={t('analysisRun.workers')}>
      <List kind="lines" items={rows.map(({ key, agent, state, tool }) => ({ key, content: <Line title={nameOf(agent)} under={tool ? t('analysisRun.tool', { tool }) : null} end={<Badge tone={TONES[state] ?? 'neutral'}>{t(`analysisRun.worker.${state}`)}</Badge>} /> }))} />
    </Section>
  );
}

function Chapters({ chapters }) {
  const { t } = useInterface();
  const { written, total } = chapters;
  return <Progress label={t('analysisRun.chapters')} value={written.length} max={total} say={t('analysisRun.chapters.of', { written: written.length, total })} />;
}

const Workspace = () => {
  const { t, session, parts } = useInterface();
  return parts.some(({ id }) => id === 'workspace') ? <Button id="run-workspace" onPress={() => session.show('workspace')}>{t('analysisRun.workspace')}</Button> : null;
};

/** While somebody is at work, or may be. What nobody has said for a minute is not known, and is not called work. */
export function Following({ it: { run, room, questions, chapters } }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const now = seen(room ?? emptyRoom(), Date.now());
  const isOver = run.state === 'finishing';
  const isSilent = run.state === 'not-known' || (!isOver && room !== null && now.state === 'not-known');
  const heard = room?.heardAt ?? null;
  const agentOf = (worker) => room?.workers.find(({ id }) => id === worker)?.agent ?? null;
  const nameOf = useNames();
  return (
    <>
      <Words id="run-state" strong>{t(isOver ? 'analysisRun.finishing' : isSilent ? 'analysisRun.silent' : room ? 'analysisRun.going' : 'analysisRun.opening')}</Words>
      <Words quiet>{isSilent && heard ? t('analysisRun.silent.since', { time: when(heard, language, 'exact') }) : t('analysisRun.since', { time: when(run.since, language) })}</Words>
      {questions.map((question) => <Question key={question.id} question={question} by={agentOf(question.worker) ? nameOf(agentOf(question.worker)) : null} onAnswer={(reply) => session.answerAnalysis(question.id, reply)} />)}
      <Workers rows={rowsOf(run.team, now)} />
      {chapters && <Chapters chapters={chapters} />}
      <Words quiet>{t('analysisRun.used.unknown')}</Words>
      <Row>
        {!isOver && <Button id="analysis-stop" starts="analysisRun.stop" onPress={() => session.stopAnalysis()}>{t('analysisRun.stop')}</Button>}
        <Workspace />
      </Row>
      {!isOver && <Words quiet>{t('analysisRun.stop.keeps')}</Words>}
    </>
  );
}

/** The app was closed over the end of a run, and its document has every part. To save it starts nobody. */
export function Left({ run }) {
  const { t, session } = useInterface();
  return (
    <Section id="run-left" level={3} calls title={t('analysisRun.left')}>
      <Words>{t('analysisRun.left.what')}</Words>
      <Code>{run.folder}</Code>
      <Row><Button id="run-save" starts="analysisRun.save" onPress={() => session.saveTeamDocument()}>{t('analysisRun.left.save')}</Button></Row>
    </Section>
  );
}

/** How the last run ended. The start below it goes on from what is in the folder. */
export function Over({ it: { run, chapters } }) {
  const { t } = useInterface();
  const { state, why, number, folder, hasDraft } = run;
  if (state === 'saved') return <Message id="run-over" tone="success">{t(run.isEndKnown === false ? 'analysisRun.saved.end-unknown' : 'analysisRun.saved', { number })}</Message>;
  return (
    <Section id="run-over" level={3} title={t(state === 'refused' ? 'analysisRun.refused' : state === 'stopped' ? 'analysisRun.stopped' : 'analysisRun.interrupted')}>
      <Words>{t(state === 'interrupted' ? 'analysisRun.over.closed' : `analysisRun.over.${why}`)}</Words>
      {chapters && <Chapters chapters={chapters} />}
      <Words quiet>{t(hasDraft ? 'analysisRun.kept.draft' : 'analysisRun.kept.folder')}</Words>
      {!hasDraft && <Code>{folder}</Code>}
    </Section>
  );
}

/** It is over, and the app could not write down how: only a person tries again. */
export function NotClosed({ run }) {
  const { t, session } = useInterface();
  return (
    <Section id="run-not-closed" level={3} calls title={t('analysisRun.not-closed')}>
      <Words>{t('analysisRun.not-closed.what')}</Words>
      <Code>{run.folder}</Code>
      <Row><Button id="analysis-run-again" starts="analysisRun.save" onPress={() => session.saveTeamDocument()}>{t('analysisRun.again')}</Button></Row>
    </Section>
  );
}
