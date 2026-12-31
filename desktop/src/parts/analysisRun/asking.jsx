import { blockedBy, depthsShown, isAway } from '../../core/engine/analysis-run.mjs';
import { when } from '../../core/when.mjs';
import { Button, Choice, Code, Facts, Field, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { useNames } from './names.jsx';

/** A sentence that speaks to an assistant, word for word, where it is, and the choice that nobody makes for the person. */
function Orders({ orders, choices }) {
  const { t, session, state: { settings: { language } } } = useInterface();
  const where = ({ place, index, by, at }) => t(`analysisRun.order.in.${place}`, { number: index + 1, author: by ?? '', time: at ? when(at, language) : '' });
  return (
    <Section id="run-orders" level={3} calls={orders.some(({ id }) => !choices[id])} title={t('analysisRun.order')}>
      <Words>{t('analysisRun.order.explain')}</Words>
      {orders.map((one, i) => (
        <Stack key={one.id} space="close">
          <Words quiet small>{where(one)}</Words>
          {one.sentences.map((sentence) => <Words key={sentence} strong>{sentence}</Words>)}
          {one.more > 0 && <Words>{t('analysisRun.order.more', { count: one.more })}</Words>}
          <Choice inSight name={`run-order-${i}`} label={t('analysisRun.order.what', { where: where(one) })} value={choices[one.id] ?? ''} options={['without', 'with'].map((value) => ({ value, text: t(`analysisRun.order.${value}`) }))} onChange={(value) => session.changeRunForm({ choices: { ...choices, [one.id]: value } })} />
        </Stack>
      ))}
    </Section>
  );
}

function Reading({ ask: { reading, comments, hasText } }) {
  const { t } = useInterface();
  const count = (value) => (value === null ? t('analysisRun.uncounted') : t('analysisRun.files', { count: value }));
  const code = reading.state === 'ok' ? [[t('analysisRun.read.documents'), count(reading.documents)], [t('analysisRun.read.memory'), count(reading.memory)], [t('analysisRun.read.others'), count(reading.others)], [t('analysisRun.read.commit'), <Code key="commit">{reading.commit}</Code>]] : [];
  return (
    <Section id="run-reading" level={3} title={t('analysisRun.read')}>
      <Words quiet>{t('analysisRun.read.how')}</Words>
      <Facts pairs={[[t('analysisRun.read.task'), t(hasText ? 'analysisRun.read.text' : 'analysisRun.read.title-only', { count: comments })], ...code]} />
      <Words quiet small>{t('analysisRun.read.links')}</Words>
    </Section>
  );
}

const readable = (code) => ['folder-gone', 'no-repository', 'no-commit', 'no-main-branch', 'no-git'].includes(code);
const ofFolder = (code) => ['folder-taken', 'folder-changed', 'branch-taken', 'apart'].includes(code);
const ofProject = (code) => `analysisRun.repository.${readable(code) ? code : 'unreadable'}`;
/** Why nothing started, in words also for a reason that this page does not know. */
const refusalOf = (t, { outcome, reason, folder }) => (outcome === 'no-folder'
  ? t('analysisRun.no-folder', { why: t(ofFolder(reason) ? `analysisRun.folder.${reason}` : ofProject(reason)), path: folder ?? '' })
  : t(`analysisRun.no.${reason}`));

/** The one thing that is in the way of a start, with what can be done about it. */
function InTheWay({ ask }) {
  const { t, session, parts } = useInterface();
  const { reading, engine, step, hasAnalysis } = ask;
  const isWrong = Object.values(engine).some((piece) => ['missing', 'too-old'].includes(piece));
  return (
    <>
      {step !== 'analysis' && <Message tone="info">{t('analysisRun.not-mine')}</Message>}
      {hasAnalysis && <Message tone="info">{t('analysisRun.there')}</Message>}
      {reading.state !== 'ok' && <Message tone="warning">{t(ofProject(reading.state))}</Message>}
      {isWrong && <><Message tone="warning">{t('analysisRun.engine')}</Message>{parts.some(({ id }) => id === 'engineCheck') && <Row><Button id="run-engine" onPress={() => session.show('engineCheck')}>{t('analysisRun.engine.look')}</Button></Row>}</>}
    </>
  );
}

function Team({ team }) {
  const { t } = useInterface();
  const nameOf = useNames();
  if (!team) return <Section id="run-team" level={3} title={t('analysisRun.team')}><Message tone="unmeasured">{t('analysisRun.team.unknown')}</Message></Section>;
  return (
    <Section id="run-team" level={3} title={t('analysisRun.team')}>
      <List kind="bullets" items={team.map((one) => ({ key: one.id, content: <Words>{isAway(one) ? t('analysisRun.team.off', { name: nameOf(one.id) }) : nameOf(one.id)}</Words> }))} />
      {team.some(isAway) && <Message tone="warning">{t('analysisRun.team.missing')}</Message>}
    </Section>
  );
}

/** Why the button cannot be pressed: the first thing to put right. The start asks the same again, on the computer's side. */
function reasonOf({ ask, form }, limit) {
  const repository = ask.reading.state === 'ok' ? null : ask.reading.state;
  return blockedBy({ ...ask, ...form, limit, repository })[0] ?? (ask.byDepth[form.depth]?.some(isAway) ? 'team' : null);
}

export function Asking({ it, again }) {
  const { t, session } = useInterface();
  const { ask, form, run, refused } = it;
  const reason = reasonOf(it, session.limitOfRun(form.limit));
  if (ask.hasAnalysis) return null;
  return (
    <>
      <InTheWay ask={ask} />
      {ask.orders.length > 0 && <Orders orders={ask.orders} choices={form.choices} />}
      <Reading ask={ask} />
      <Section id="run-depth" level={3} title={t('analysisRun.depth')}>
        <Choice inSight name="run-depth-choice" label={t('analysisRun.depth.choose')} value={form.depth} options={depthsShown.map(({ id }) => ({ value: id, text: t(`analysisRun.depth.${id}`) }))} onChange={(depth) => session.changeRunForm({ depth })} />
        <Words quiet>{t('analysisRun.depth.why')}</Words>
        <Words quiet>{t('analysisRun.depth.security')}</Words>
        <Field name="run-note" label={t(ask.hasText ? 'analysisRun.note' : 'analysisRun.note.needed')} hint={t('analysisRun.note.hint')} lines={2} required={!ask.hasText} value={form.note} onChange={(note) => session.changeRunForm({ note })} />
        <Field name="run-limit" label={t('analysisRun.limit')} hint={t('analysisRun.limit.hint')} required value={form.limit} onChange={(limit) => session.changeRunForm({ limit })} />
      </Section>
      <Team team={ask.byDepth[form.depth]} />
      <Section id="run-writes" level={3} title={t('analysisRun.writes')}>
        <Words>{t('analysisRun.writes.what')}</Words>
        <Facts pairs={[[t('analysisRun.writes.branch'), <Code key="branch">{ask.where.branch}</Code>], [t('analysisRun.writes.file'), <Code key="file">{ask.where.files.join(', ')}</Code>]]} />
        <Words quiet>{t('analysisRun.writes.after')}</Words>
      </Section>
      {refused && <Message id="run-refused" tone="warning">{refusalOf(t, refused)}</Message>}
      {reason && <Words id="run-why" quiet>{t(`analysisRun.why.${reason}`)}</Words>}
      <Row>
        <Button id="analysis-start" disabled={reason !== null} starts="analysisRun.start" onPress={() => session.startAnalysis()}>{t(run && run.state !== 'saved' ? 'analysisRun.go-on' : 'analysisRun.start')}</Button>
        {again}
      </Row>
      <Words quiet>{t('analysisRun.start.asks')}</Words>
    </>
  );
}
