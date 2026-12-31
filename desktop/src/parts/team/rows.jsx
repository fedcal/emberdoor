import { Badge, Button, Disclosure, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';
import { jobOf } from '../../core/engine/jobs.mjs';
import { callsOf } from '../../core/tasks/people.mjs';
import { visibleLine } from '../../core/tasks/suspect-text.mjs';
import { when } from '../../core/when.mjs';
import { reasonSaid, reasonsSaid, sayId } from './said.mjs';
import { KNOWN } from './words.mjs';

export function useSay() {
  const { t, session, state, platform } = useInterface();
  return { t, session, state, platform, say: sayId(t, KNOWN) };
}

const departmentOf = (t, id) => t(`departments.name.${id.replace(/^[a-z]+-/, '')}`);

/** "Department · id", under a job title. */
const whoOf = (t, id) => `${departmentOf(t, id.slice(0, id.indexOf(':')))} · ${id}`;

/**
 * `(agent, change, kind) => words`: who made that choice and when, or null when the file does not say it. A name that reads like
 * another one, or like "you", has its account beside it.
 */
export function useChosen(choices) {
  const { t, state } = useSay();
  const known = choices.filter(({ by, at }) => by && at);
  const names = Object.fromEntries(known.filter(({ by }) => by.name).map(({ by }) => [by.account, by.name]));
  const calls = callsOf(known.map(({ by }) => by.account), names, [t('team.you')]);
  const nameOf = ({ account, isMe }) => {
    if (isMe) return t('team.you');
    if (calls[account] === 'name') return visibleLine(names[account]);
    return calls[account] === 'both' ? t('task.person.both', { name: visibleLine(names[account]), account }) : t('team.account', { account });
  };
  return (agent, change, kind = null) => {
    const one = known.find((given) => given.agent === agent && given.change === change && given.kind === kind);
    return one ? t(`team.by.${change}`, { who: nameOf(one.by), at: when(one.at, state.settings.language) }) : null;
  };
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

function StandIn({ row, standIn, can, chosen, onChange }) {
  const { t } = useSay();
  return (
    <Stack space="tight">
      <Row><Badge tone="warning">{t('team.stand-in.badge')}</Badge></Row>
      <Words quiet small>{standIn.kind === null ? t('team.stand-in.unknown') : t('team.stand-in', { kind: standIn.kind })}</Words>
      {chosen && <Words quiet small>{chosen}</Words>}
      {can && <Row><Button id={`team-change-${row.id}`} name={t('team.pick.change.name')} onPress={() => onChange(standIn.kind, `team-change-${row.id}`)}>{t('team.pick.change')}</Button></Row>}
    </Stack>
  );
}

export function Member({ row, can, steps, chosen, onDrop, onChange }) {
  const { t, say, state } = useSay();
  const job = jobOf(t, row.id);
  const places = new Intl.ListFormat(state.settings.language).format(steps.map(String));
  const why = row.reasons.map((one) => reasonSaid(say, one, t));
  const point = row.reasons.map((one) => one.point).find(Boolean);
  const id = `team-remove-${row.id}`;
  return (
    <Stack space="tight" data={{ agent: row.id }}>
      <Line title={job} under={whoOf(t, row.id)}
        end={can && !row.lock && <Row><Button id={id} name={`${t('team.remove')} ${job}`} starts="team.change" onPress={() => onDrop(row, id)}>{t('team.remove')}</Button></Row>} />
      <Words small>{[...why, row.by === 'person' && row.standsIn.length === 0 && (chosen(row.id, 'added') ?? t('team.by-you'))].filter(Boolean).join(' ')}</Words>
      {point && <Words quiet small>{t('team.from', { point })}</Words>}
      {steps.length > 0 && <Words quiet small>{t('team.when', { steps: places })}</Words>}
      {row.lock && <Words quiet small>{say(`team.rule.${row.lock.rule}.lock`, row.lock.text)}</Words>}
      {row.standsIn.map((standIn) => <StandIn key={standIn.kind ?? ''} row={row} standIn={standIn} can={can} chosen={chosen(row.id, 'stands-in', standIn.kind)} onChange={onChange} />)}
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

/** Nobody wonders whether somebody forgot the lawyer: each department that is not called says why. */
function NotCalled({ departments }) {
  const { t, say } = useSay();
  if (departments.length === 0) return null;
  return (
    <Disclosure id="team-not-called" title={t('team.not-called', { count: departments.length })}>
      <List kind="lines" items={departments.map(({ department, room, reasons }) => ({
        key: `${department}-${room}`, data: { 'not-called': room ?? department },
        content: <Stack space="tight"><Words label>{departmentOf(t, room ?? department)}</Words><Words small>{reasonsSaid(say, reasons, t) ?? t('team.not-called.unknown')}</Words></Stack>,
      }))} />
    </Disclosure>
  );
}

/** Who begins, who works side by side, and who waits. */
export function Order({ view }) {
  const { t } = useSay();
  const wordFor = (i, isAlone) => t(`team.order.${i === 0 ? 'first' : 'then'}${isAlone ? '' : '.together'}`);
  return (
    <Section id="team-order" title={t('team.order')}>
      <List kind="numbers" items={view.order.map((ids, i) => ({ key: String(i), content: <Words>{`${wordFor(i, ids.length === 1)} ${ids.map((id) => jobOf(t, id)).join(', ')}`}</Words> }))} />
      {view.order.length > 1 && <Words quiet small>{t('team.order.waits')}</Words>}
      {view.gaps.length > 0 && <Words quiet small>{t('team.order.gap')}</Words>}
    </Section>
  );
}

export function Off({ view, can, chosen, others }) {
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
          <Words small>{row.isRemoved ? [chosen(row.id, 'removed') ?? t('team.removed'), say(`team.rule.${row.loses?.rule}.loses`, row.loses?.text)].filter(Boolean).join(' ') : t(`team.verdict.${row.verdict}`)}</Words>
          {!row.isRemoved && row.verdict === 'maybe' && <Row><Badge tone="warning">{t('team.badge.maybe')}</Badge></Row>}
        </Stack>
      ),
    };
  };
  return (
    <Section id="team-off" title={t(maybe ? 'team.off.maybe' : 'team.off')}>
      {view.off.length > 0 && <List kind="lines" items={view.off.map(line)} />}
      <NotCalled departments={view.notCalled} />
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
