import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Choice, Link, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useIsThere } from '../../ui/room.jsx';
import { PageState } from '../../ui/task-pieces.jsx';
import { jobOf } from '../../core/engine/jobs.mjs';
import { Removing, Standing } from './panels.jsx';
import { AnalysisTeam, Gap, Member, Off, Order, useChosen, useSay } from './rows.jsx';
import { areasSaid } from './said.mjs';

const REASONS = ['no-account', 'no-author', 'no-analysis', 'not-assigned', 'team-file-not-read', 'team-file-no-file', 'not-allowed', 'too-many', 'branch-moved'];
const FAULTS = { 'no-file': 'team.file-no-file', newer: 'team.file-newer', 'other-task': 'team.file-of-other' };
const FAILURES = ['team-no-program', 'team-no-answer', 'team-not-read'];
const STAGES = { after: 'team.after', unknown: 'team.unknown-stage' };

function Notices({ view, can }) {
  const { t, say, session } = useSay();
  return (
    <>
      {STAGES[view.stage] && <Message id="team-read-only" tone={view.stage === 'unknown' ? 'unmeasured' : 'info'}>{t(STAGES[view.stage])}</Message>}
      {view.isUnreadable && (
        <Stack space="tight">
          <Message id="team-unreadable" tone="warning">{t(FAULTS[view.fault] ?? 'team.file-unreadable', { task: view.otherTask })}</Message>
          {view.stage === 'assigned' && view.fault !== 'no-file' && <Row><Button id="team-reset" starts="team.change" onPress={() => session.changeTeam({ act: 'reset' })}>{t('team.reset')}</Button></Row>}
        </Stack>
      )}
      {view.state === 'cannot-propose' && (
        <Stack space="tight">
          <Message id="team-cannot" tone="unmeasured">{`${t('team.cannot')} ${t('team.base')}`}</Message>
          <Row><Button id="team-to-analysis" onPress={() => session.show('task')}>{t('team.open-task')}</Button></Row>
        </Stack>
      )}
      {view.isStale && (
        <Stack space="tight">
          <Message tone="warning">{t('team.confirm-again')}</Message>
          {can && <Row><Button starts="team.change" onPress={() => session.changeTeam({ act: 'confirm' })}>{t('team.confirm')}</Button></Row>}
        </Stack>
      )}
      {view.refused.length > 0 && !view.isUnreadable && <Message id="team-refused" tone="warning">{[t('team.refused'), ...view.refused.map((one) => `${one.id ? `${jobOf(t, one.id)}: ` : ''}${t(one.why === 'locked' ? 'team.refused.locked' : 'team.refused.rule')}`)].join(' ')}</Message>}
      {view.notAnswered.length > 0 && <Words quiet small>{t('team.unanswered', { areas: areasSaid(say, view.notAnswered) })}</Words>}
      {view.doubts.map((doubt) => <Words key={`${doubt.rule}-${doubt.areas.join()}`} quiet small>{say(`team.doubt.${doubt.rule}`, doubt.text, { area: areasSaid(say, [doubt.areas[0]]) })}</Words>)}
    </>
  );
}

function Others({ view }) {
  const { t, session } = useSay();
  const [agent, setAgent] = useState('');
  const options = [{ value: '', text: t('team.pick.none') }, ...view.others.map(({ id }) => ({ value: id, text: `${jobOf(t, id)} · ${id}` }))];
  return (
    <>
      <Choice name="team-other" label={t('team.others')} value={agent} options={options} onChange={setAgent} />
      <Row><Button id="team-other-add" disabled={!agent} starts="team.change" onPress={() => { setAgent(''); return session.changeTeam({ act: 'add', agent }); }}>{t('team.add')}</Button></Row>
    </>
  );
}

/** The panel that is open, or null. The keyboard goes into it, and back to what opened it, or to the title after a write. */
function usePanel() {
  const { platform } = useSay();
  const [panel, setPanel] = useState(null);
  const back = useRef(null);
  useEffect(() => {
    if (panel) platform.focus('team-panel');
    else if (back.current) { platform.focus(back.current); back.current = null; }
  }, [panel, platform]);
  return {
    panel,
    open(what, from) { back.current = from; setPanel(what); },
    close() { setPanel(null); },
    done() { back.current = 'title'; setPanel(null); },
  };
}

function Members({ view, can, chosen, panel }) {
  const { t, session } = useSay();
  const gaps = view.gaps.length;
  /** Who was added by a person is taken off at once, as drawn; who is there by rule is asked about first. */
  const drop = (row, from) => (row.by === 'person' && row.standsIn.length === 0 ? session.changeTeam({ act: 'remove', agent: row.id }) : panel.open({ drop: row.id }, from));
  const stepsOf = (id) => view.order.flatMap((ids, i) => (ids.includes(id) ? [i + 1] : []));
  const change = (kind, from) => panel.open({ kind, isChosen: true }, from);
  return (
    <Section id="team-members" title={t(gaps ? 'team.members.gap' : 'team.members', { count: view.rows.length })}>
      {view.rows.map((row) => <Member key={row.id} row={row} can={can} steps={stepsOf(row.id)} chosen={chosen} onDrop={drop} onChange={change} />)}
      {view.gaps.map((gap) => <Gap key={`${gap.rule}-${gap.kind}`} gap={gap} can={can} onPick={(kind, from) => panel.open({ kind, isChosen: false }, from)} />)}
      {can && view.changes.length > 0 && <Row><Button id="team-reset" starts="team.change" onPress={() => session.changeTeam({ act: 'reset' })}>{t('team.reset')}</Button></Row>}
    </Section>
  );
}

/** E-19 is where this leads. Until that page exists the button is not there. */
function Confirm({ view }) {
  const { t, session } = useSay();
  const isThere = useIsThere();
  if (!isThere('devStart')) return null;
  const why = (view.gaps.length > 0 && 'team.confirm-team.gap') || (view.rows.some((row) => row.available !== 'yes') && 'team.confirm-team.missing');
  return (
    <Stack space="tight">
      <Row><Button id="team-go" primary disabled={Boolean(why)} onPress={() => session.show('devStart')}>{t('team.confirm-team')}</Button></Row>
      {why && <Words quiet small>{t(why)}</Words>}
    </Stack>
  );
}

function Team({ view }) {
  const { t } = useSay();
  const panel = usePanel();
  const chosen = useChosen(view.choices);
  const workers = view.rows.length;
  const can = view.stage === 'assigned' && !view.isUnreadable;
  const open = can ? panel.panel : null;
  const dropping = view.rows.find((one) => one.id === open?.drop);
  return (
    <>
      <Notices view={view} can={can} />
      {dropping && <Removing row={dropping} onDone={panel.done} onClose={panel.close} />}
      {open && 'kind' in open && <Standing kind={open.kind} isChosen={open.isChosen} candidates={view.candidates} onDone={panel.done} onClose={panel.close} />}
      <Members view={view} can={can} chosen={chosen} panel={panel} />
      <Order view={view} />
      <Off view={view} can={can} chosen={chosen} others={<Others view={view} />} />
      {can && <Confirm view={view} />}
      <AnalysisTeam agents={view.analysisTeam} />
      <Section id="team-cost" title={t('team.cost.title')}>
        <Words>{[workers === 1 ? t('team.cost.one') : workers > 1 && t('team.cost.count', { count: workers }), t('team.cost')].filter(Boolean).join(' ')}</Words>
        <Row><Badge tone="unmeasured">{t('team.cost.unknown')}</Badge></Row>
      </Section>
    </>
  );
}

function Body({ task, project, team }) {
  const { t, session } = useSay();
  if (!project || !task) return <PageState id="team-none" kind="empty" title={t('team.no-task')} actions={<Button id="team-to-tasks" primary onPress={() => session.show('tasks')}>{t('task.leave')}</Button>} />;
  const view = team?.id === task.id ? team.view : null;
  if (!view) return <PageState id="team-loading" kind="loading" shape="cards" title={t('team.loading')} />;
  if (view.state === 'failed') {
    return <PageState id="team-failed" kind="error" title={t('team.failed')} actions={<><Button onPress={session.readTeam}>{t('team.again')}</Button><Button onPress={() => session.show('engineCheck')}>{t('team.engine')}</Button></>}>{t(FAILURES.includes(view.error) ? `team.failed.${view.error}` : 'team.failed.unlisted', { reason: view.error })}</PageState>;
  }
  if (view.state === 'before') return <AnalysisTeam agents={view.analysisTeam} />;
  if (view.state === 'no-analysis') return <PageState id="team-empty" kind="empty" title={t('team.no-analysis')} actions={<Button primary onPress={() => session.show('task')}>{t('team.open-task')}</Button>} />;
  return (
    <>
      {team.refused && <Message id="team-not-saved" tone="warning">{t(REASONS.includes(team.refused) ? `team.reason.${team.refused}` : 'team.reason.unlisted', { reason: team.refused })}</Message>}
      <Team view={view} />
    </>
  );
}

export default function TeamScreen() {
  const { t, session, state } = useSay();
  return (
    <Stack>
      <Body task={state.task} project={state.project} team={state.team} />
      <Row>
        <Link id="team-back" onPress={() => session.show('workspace')}>{t('team.workspace')}</Link>
        <Link id="team-departments" onPress={() => session.show('departments')}>{t('team.departments')}</Link>
      </Row>
    </Stack>
  );
}
