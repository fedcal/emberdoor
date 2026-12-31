import { useEffect } from 'react';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Facts, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const FREE = ['stopped', 'released', 'free'];
const TONES = { stopped: 'success', free: 'success', released: 'warning', running: 'info', 'no-answer': 'warning', 'not-written': 'danger' };

/** How the last thing went. The folder is called free only when nothing else holds it. */
function Result({ result: { outcome, folder }, others }) {
  const { t } = useInterface();
  const isFree = FREE.includes(outcome);
  const title = !isFree ? (outcome === 'no-answer' ? 'runHeld.no-answer' : 'runHeld.not-freed') : others ? 'runHeld.one-closed' : 'runHeld.free';
  return (
    <Section id="held-result" focusable title={t(title)}>
      <Message tone={TONES[outcome] ?? 'warning'}>{t(`runHeld.result.${outcome}`)}</Message>
      {isFree && others && <Words>{t('runHeld.result.others')}</Words>}
      {outcome === 'released' && <><Words strong>{t('runHeld.read-changes')}</Words>{folder && <Code>{folder}</Code>}</>}
    </Section>
  );
}

function Held({ hold: { runId, folder, phase, since, because, tried }, at, several }) {
  const { t, session, state } = useInterface();
  const time = (iso) => when(iso, state.settings.language);
  const which = { number: at + 1 };
  const isLeft = because === 'left';
  const facts = [
    [t('runHeld.since'), since === null ? t('runHeld.since.unknown') : time(since)],
    [t('runHeld.where'), folder === null ? t('runHeld.where.unknown') : <Code key="folder">{folder}</Code>],
    [t('runHeld.why'), t(`runHeld.why.${because}`)],
    ...(tried ? [[t('runHeld.tried'), t('runHeld.tried.at', { time: time(tried) })]] : []),
  ];
  const name = (key) => (several ? t(`${key}.name`, which) : undefined);
  return (
    <Section id={`held-${at}`} title={t(`runHeld.what.${phase ?? 'unknown'}`)} badge={<Badge tone="unmeasured">{t('runHeld.badge')}</Badge>}>
      <Facts pairs={facts} />
      <Words quiet>{t(isLeft ? 'runHeld.look.explain' : 'runHeld.stop.explain')}</Words>
      <Row>
        <Button id={`held-stop-${at}`} name={name(isLeft ? 'runHeld.look' : 'runHeld.stop')} starts="runHeld.stop" onPress={() => session.stopHeld(runId)}>{t(isLeft ? 'runHeld.look' : 'runHeld.stop')}</Button>
        <Button id={`held-release-${at}`} name={name('runHeld.release')} starts="runHeld.release" onPress={() => session.releaseHeld(runId)}>{t('runHeld.release')}</Button>
      </Row>
    </Section>
  );
}

function HowToLook() {
  const { t } = useInterface();
  return (
    <Section id="held-how" title={t('runHeld.how')}>
      <List kind="numbers" items={['windows', 'programs', 'files'].map((key) => ({ key, content: <Words>{t(`runHeld.how.${key}`)}</Words> }))} />
      <Words quiet>{t('runHeld.how.unsure')}</Words>
      <Words>{t('runHeld.release.explain')}</Words>
    </Section>
  );
}

export default function RunHeldScreen({ taskId }) {
  const { t, session, state: { runHeld } } = useInterface();
  useEffect(() => { session.readHeld(taskId); }, [session, taskId]);
  if (runHeld?.id !== taskId) return null;
  const { holds, result } = runHeld;
  return (
    <>
      {result && <Result result={result} others={holds.length > 0} />}
      {holds.length > 0 && (
        <Section id="run-held" calls title={t('runHeld.title')}>
          <Words>{holds.length > 1 ? t('runHeld.lead.several', { count: holds.length }) : t('runHeld.lead')}</Words>
          <Words strong>{t('runHeld.by-itself')}</Words>
          <Words>{t('runHeld.by-itself.explain')}</Words>
        </Section>
      )}
      {holds.map((hold, at) => <Held key={hold.runId} hold={hold} at={at} several={holds.length > 1} />)}
      {holds.length > 0 && <HowToLook />}
    </>
  );
}
