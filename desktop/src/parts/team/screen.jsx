import { useState } from 'react';
import { Badge, Button, Choice, Link, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState } from '../../ui/task-pieces.jsx';
import { areasSaid, reasonSaid, sayId } from './said.mjs';
import { KNOWN } from './words.mjs';

const REASONS = ['no-account', 'no-author', 'no-analysis'];
const FAILURES = ['team-no-program', 'team-no-answer', 'team-not-read'];

function useSay() {
  const { t, session, state } = useInterface();
  return { t, session, state, say: sayId(t, KNOWN) };
}

const nameOf = (id) => id.split(':').slice(1).join(':');
const depOf = (say, id) => say(`departments.name.${id.replace(/^[a-z]+-/, '')}`, null) ?? id;

function Unavailable({ available }) {
  const { t, session } = useSay();
  if (available === 'yes') return null;
  return (
    <Stack space="tight">
      <Message tone="warning">{`${t(`team.unavailable.${available}`)} ${t('team.unavailable.hint')}`}</Message>
      <Row><Button onPress={() => session.show('plugins')}>{t('team.plugins')}</Button></Row>
    </Stack>
  );
}

function Member({ row, onDrop }) {
  const { t, say } = useSay();
  const [standIn] = row.standsIn;
  const why = row.reasons.map((one) => reasonSaid(say, one, t));
  const point = row.reasons.map((one) => one.point).find(Boolean);
  return (
    <Stack space="tight" data={{ agent: row.id }}>
      <Line title={`${nameOf(row.id)} · ${depOf(say, row.department)}`}
        under={[...why, point && t('team.from', { point }), row.by === 'person' && t('team.by-you')].filter(Boolean).join(' ')}
        end={!row.lock && <Row><Button name={`${t('team.remove')} ${nameOf(row.id)}`} onPress={onDrop}>{t('team.remove')}</Button></Row>} />
      {row.lock && <Words quiet small>{say(`team.rule.${row.lock.rule}.lock`, row.lock.text)}</Words>}
      {standIn && <Badge tone="warning">{standIn.kind === null ? t('team.stand-in.unknown') : t('team.stand-in', { kind: standIn.kind })}</Badge>}
      <Unavailable available={row.available} />
    </Stack>
  );
}

/** What is lost is read before anything is taken off, and nothing is changed until the second press. */
function Removing({ row, onClose }) {
  const { t, say, session } = useSay();
  return (
    <Section id="team-removing" title={t('team.remove.title')} calls>
      <Words>{nameOf(row.id)}</Words>
      {row.loses && <Words>{say(`team.rule.${row.loses.rule}.loses`, row.loses.text)}</Words>}
      <Words quiet>{t('team.remove.record')}</Words>
      <Row>
        <Button starts="team.change" onPress={() => { onClose(); return session.changeTeam({ act: 'remove', agent: row.id }); }}>{t('team.remove.yes')}</Button>
        <Button onPress={onClose}>{t('team.keep')}</Button>
      </Row>
    </Section>
  );
}

/** A gap: the place is empty until a person chooses. Nobody is chosen or suggested beforehand. */
function Gap({ gap, candidates, index }) {
  const { t, say, session } = useSay();
  const [agent, setAgent] = useState('');
  const kind = gap.kind ?? null;
  const options = [{ value: '', text: t('team.pick.none') }, ...candidates.map(({ id }) => ({ value: id, text: id }))];
  return (
    <Stack space="tight" data={{ gap: gap.rule }}>
      <Message tone="warning">{say(`team.gap.${gap.rule}`, gap.text, { kind: kind ?? t('team.kind.unknown'), given: gap.given })}</Message>
      {gap.rule !== 'kind-not-known' && (
        <>
          <Choice name={`team-pick-${index}`} label={t('team.pick')} hint={t('team.pick.record')} value={agent} options={options} onChange={setAgent} />
          <Row><Button disabled={!agent} starts="team.change" onPress={() => session.changeTeam({ act: 'stand-in', agent, kind })}>{t('team.pick.yes')}</Button></Row>
        </>
      )}
    </Stack>
  );
}

function Off({ view }) {
  const { t, say, session } = useSay();
  const [agent, setAgent] = useState('');
  const line = (row) => ({
    key: row.id, data: { agent: row.id },
    content: <Line title={`${nameOf(row.id)} · ${depOf(say, row.department)}`}
      under={row.isRemoved ? say(`team.rule.${row.loses?.rule}.loses`, row.loses?.text) : t(`team.verdict.${row.verdict}`)}
      end={<Row><Button name={`${t(row.isRemoved ? 'team.put-back' : 'team.add')} ${nameOf(row.id)}`} starts="team.change" onPress={() => session.changeTeam({ act: 'add', agent: row.id })}>{t(row.isRemoved ? 'team.put-back' : 'team.add')}</Button></Row>} />,
  });
  return (
    <Section id="team-off" title={t('team.off')}>
      {view.off.length > 0 && <List kind="lines" items={view.off.map(line)} />}
      <Choice name="team-other" label={t('team.others')} value={agent} options={[{ value: '', text: t('team.pick.none') }, ...view.others.map(({ id }) => ({ value: id, text: id }))]} onChange={setAgent} />
      <Row><Button disabled={!agent} starts="team.change" onPress={() => { setAgent(''); return session.changeTeam({ act: 'add', agent }); }}>{t('team.add')}</Button></Row>
    </Section>
  );
}

function Notices({ view }) {
  const { t, say, session } = useSay();
  return (
    <>
      {view.state === 'cannot-propose' && <Message id="team-cannot" tone="unmeasured">{`${t('team.cannot')} ${t('team.base')}`}</Message>}
      {view.isStale && (
        <Stack space="tight">
          <Message tone="warning">{t('team.confirm-again')}</Message>
          <Row><Button starts="team.change" onPress={() => session.changeTeam({ act: 'confirm' })}>{t('team.confirm')}</Button></Row>
        </Stack>
      )}
      {view.refused.length > 0 && <Message id="team-refused" tone="warning">{[t('team.refused'), ...view.refused.map((one) => `${one.id ? `${nameOf(one.id)}: ` : ''}${t(one.why === 'locked' ? 'team.refused.locked' : 'team.refused.rule')}`)].join(' ')}</Message>}
      {view.notAnswered.length > 0 && <Words quiet small>{t('team.unanswered', { areas: areasSaid(say, view.notAnswered) })}</Words>}
      {view.doubts.map((doubt) => <Words key={`${doubt.rule}-${doubt.areas.join()}`} quiet small>{say(`team.doubt.${doubt.rule}`, doubt.text, { area: areasSaid(say, [doubt.areas[0]]) })}</Words>)}
    </>
  );
}

function Team({ view }) {
  const { t, session } = useSay();
  const [dropping, setDropping] = useState(null);
  const row = view.rows.find((one) => one.id === dropping);
  return (
    <>
      <Notices view={view} />
      {row && <Removing row={row} onClose={() => setDropping(null)} />}
      <Section id="team-members" title={t('team.members')}>
        {view.rows.map((one) => <Member key={one.id} row={one} onDrop={() => setDropping(one.id)} />)}
        {view.gaps.length > 0 && <Words label>{t('team.gap.title')}</Words>}
        {view.gaps.map((gap, i) => <Gap key={`${gap.rule}-${gap.kind}`} gap={gap} index={i} candidates={view.candidates} />)}
        {view.covered.map((gap) => <Row key={gap.by}><Button starts="team.change" onPress={() => session.changeTeam({ act: 'no-stand-in', kind: gap.kind })}>{t('team.pick.undo')}</Button></Row>)}
        {view.changes.length > 0 && <Row><Button starts="team.change" onPress={() => session.changeTeam({ act: 'reset' })}>{t('team.reset')}</Button></Row>}
      </Section>
      <Off view={view} />
      <Section id="team-cost" title={t('team.cost.title')}>
        <Words>{t('team.cost')}</Words>
        <Badge tone="unmeasured">{t('team.cost.unknown')}</Badge>
      </Section>
    </>
  );
}

function Body({ task, project, team }) {
  const { t, session } = useSay();
  if (!project || !task) return <PageState id="team-none" kind="empty" title={t('team.no-task')} />;
  const view = team?.id === task.id ? team.view : null;
  if (!view) return <PageState id="team-loading" kind="loading" title={t('team.loading')} />;
  if (view.state === 'failed') {
    return <PageState id="team-failed" kind="error" title={t('team.failed')} actions={<><Button onPress={session.readTeam}>{t('team.again')}</Button><Button onPress={() => session.show('engineCheck')}>{t('team.engine')}</Button></>}>{t(FAILURES.includes(view.error) ? `team.failed.${view.error}` : 'team.failed.unlisted', { reason: view.error })}</PageState>;
  }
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
