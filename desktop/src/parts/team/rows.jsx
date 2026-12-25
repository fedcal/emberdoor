import { Badge, Button, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';
import { jobOf } from '../../core/engine/jobs.mjs';
import { reasonSaid, sayId } from './said.mjs';
import { KNOWN } from './words.mjs';

export function useSay() {
  const { t, session, state, platform } = useInterface();
  return { t, session, state, platform, say: sayId(t, KNOWN) };
}

/** "Department · id", under a job title. */
function whoOf(t, id) {
  const department = id.slice(0, id.indexOf(':')).replace(/^[a-z]+-/, '');
  return `${t(`departments.name.${department}`)} · ${id}`;
}

function Unavailable({ available, can }) {
  const { t, session } = useSay();
  if (available === 'yes') return null;
  return (
    <Stack space="tight">
      <Message tone="warning">{`${t(`team.unavailable.${available}`)} ${t('team.unavailable.hint')}`}</Message>
      {can && <Row><Button onPress={() => session.show('plugins')}>{t('team.plugins')}</Button></Row>}
    </Stack>
  );
}

function StandIn({ row, standIn, can, onChange }) {
  const { t } = useSay();
  return (
    <Stack space="tight">
      <Row><Badge tone="warning">{t('team.stand-in.badge')}</Badge></Row>
      <Words quiet small>{standIn.kind === null ? t('team.stand-in.unknown') : t('team.stand-in', { kind: standIn.kind })}</Words>
      {can && <Row><Button id={`team-change-${row.id}`} name={t('team.pick.change.name')} onPress={() => onChange(standIn.kind, `team-change-${row.id}`)}>{t('team.pick.change')}</Button></Row>}
    </Stack>
  );
}

export function Member({ row, can, onDrop, onChange }) {
  const { t, say } = useSay();
  const job = jobOf(t, row.id);
  const why = row.reasons.map((one) => reasonSaid(say, one, t));
  const point = row.reasons.map((one) => one.point).find(Boolean);
  const id = `team-remove-${row.id}`;
  return (
    <Stack space="tight" data={{ agent: row.id }}>
      <Line title={job} under={whoOf(t, row.id)}
        end={can && !row.lock && <Row><Button id={id} name={`${t('team.remove')} ${job}`} starts="team.change" onPress={() => onDrop(row, id)}>{t('team.remove')}</Button></Row>} />
      <Words small>{[...why, row.by === 'person' && t('team.by-you')].filter(Boolean).join(' ')}</Words>
      {point && <Words quiet small>{t('team.from', { point })}</Words>}
      {row.lock && <Words quiet small>{say(`team.rule.${row.lock.rule}.lock`, row.lock.text)}</Words>}
      {row.standsIn.map((standIn) => <StandIn key={standIn.kind ?? ''} row={row} standIn={standIn} can={can} onChange={onChange} />)}
      <Unavailable available={row.available} can={can} />
    </Stack>
  );
}

/** A gap: the place is empty until a person chooses. */
export function Gap({ gap, can, onPick }) {
  const { t, say } = useSay();
  const id = `team-gap-${gap.rule}-${gap.kind ?? ''}`;
  return (
    <Stack space="tight" data={{ gap: gap.rule }}>
      <Words label>{t('team.gap.title')}</Words>
      <Message tone="warning">{say(`team.gap.${gap.rule}`, gap.text, { kind: gap.kind ?? t('team.kind.unknown'), given: gap.given })}</Message>
      {can && gap.rule !== 'kind-not-known' && <Row><Button id={id} onPress={() => onPick(gap.kind ?? null, id)}>{t('team.pick.open')}</Button></Row>}
    </Stack>
  );
}

export function Off({ view, can, others }) {
  const { t, say, session } = useSay();
  const maybe = view.off.some((row) => !row.isRemoved && row.verdict === 'maybe');
  const line = (row) => {
    const job = jobOf(t, row.id);
    const word = t(row.isRemoved ? 'team.put-back' : 'team.add');
    return {
      key: row.id, data: { agent: row.id },
      content: (
        <Stack space="tight">
          <Line title={job} under={whoOf(t, row.id)}
            end={can && <Row><Button name={`${word} ${job}`} starts="team.change" onPress={() => session.changeTeam({ act: 'add', agent: row.id })}>{word}</Button></Row>} />
          <Words small>{row.isRemoved ? [t('team.removed'), say(`team.rule.${row.loses?.rule}.loses`, row.loses?.text)].filter(Boolean).join(' ') : t(`team.verdict.${row.verdict}`)}</Words>
          {!row.isRemoved && row.verdict === 'maybe' && <Row><Badge tone="warning">{t('team.badge.maybe')}</Badge></Row>}
        </Stack>
      ),
    };
  };
  return (
    <Section id="team-off" title={t(maybe ? 'team.off.maybe' : 'team.off')}>
      {view.off.length > 0 && <List kind="lines" items={view.off.map(line)} />}
      {can && others}
    </Section>
  );
}

export function AnalysisTeam({ agents }) {
  const { t } = useSay();
  return (
    <Section id="team-analysis" title={t('team.analysis-team')}>
      {!agents && <Message tone="unmeasured">{t('team.analysis-team.unknown')}</Message>}
      {agents && (
        <>
          <Words quiet small>{t('team.analysis-team.note')}</Words>
          <List kind="lines" items={agents.map(({ id, available }) => ({
            key: id, data: { analyst: id },
            content: <Stack space="tight"><Line title={jobOf(t, id)} under={whoOf(t, id)} />{available !== 'yes' && <Words quiet small>{t(`team.unavailable.${available}`)}</Words>}</Stack>,
          }))} />
        </>
      )}
    </Section>
  );
}
