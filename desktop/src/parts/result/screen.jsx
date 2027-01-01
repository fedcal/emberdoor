import { useEffect } from 'react';
import { View } from 'react-native';
import { Badge, Button, Loading, Message, Row, Words } from '../../ui/kit.jsx';
import { hasPage } from '../../core/tasks/page.mjs';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';

const STOPPED = Object.freeze({ gone: 'result.gone', 'no-analysis': 'result.no-analysis', absent: 'result.no-branch', 'no-repository': 'result.no-repository', unreadable: 'result.unreadable' });
const PROOFS_SAID = Object.freeze({ absent: 'result.proofs.absent', damaged: 'result.proofs.damaged', old: 'result.proofs.old' });
/** Each outcome has a sign of its own: only a test with its result is drawn as proven. */
const TONES = Object.freeze({ proven: 'success', there: 'info', said: 'unmeasured', 'by-hand': 'warning', failed: 'danger', 'test-missing': 'unmeasured', 'not-proven': 'unmeasured' });
const CHECKS = Object.freeze({ green: 'result.checks.green', red: 'result.checks.red', none: 'result.checks.none' });

/** One condition: what may be said of it, which tests are named for it, and where that comes from. */
function Condition({ one, commit }) {
  const { t } = useInterface();
  return (
    <Line
      title={`${one.id}. ${one.text}`}
      under={(
        <View>
          <Row><Badge tone={TONES[one.outcome]}>{t(`result.outcome.${one.outcome}`)}</Badge></Row>
          <Words quiet>{t(`result.from.${one.outcome}`, { commit })}</Words>
          {one.proofs.map((proof) => (
            <Words key={`${proof.of} ${proof.file} ${proof.name}`} quiet small>
              {proof.kind === 'none' ? t(`result.none.${proof.of}`, { reason: proof.reason }) : t(`result.${proof.kind}.${proof.of}`, { name: proof.name })}
              {proof.file ? ` (${proof.file})` : ''}
            </Words>
          ))}
        </View>
      )}
    />
  );
}

function StoodIn({ stoodIn }) {
  const { t } = useInterface();
  if (stoodIn.state !== 'read') return <Message id="result-team-unread" tone="unmeasured">{t('result.team.unread')}</Message>;
  return stoodIn.entries.map(({ agent, kind, by }) => (
    <Message key={`${agent} ${kind}`} id="result-stood-in" tone="warning">{t(by ? 'result.stood-in' : 'result.stood-in.unnamed', { agent, kind: kind ?? t('result.kind.unknown'), by: by ?? '' })}</Message>
  ));
}

/** A thing that the analysis does not speak of does not go in unsaid (E-22): the analysis changes, or it is another task. */
function SomethingElse() {
  const { t, session, parts } = useInterface();
  const create = () => { session.beginTask(); return session.show('taskCreate'); };
  return (
    <>
      <Words strong>{t('result.else')}</Words>
      <Words quiet>{t('result.else.say')}</Words>
      <Row>
        <Button id="change-analysis" onPress={() => session.moveTo('panel-analysis')}>{t('result.else.analysis')}</Button>
        {hasPage(parts, 'taskCreate') && <Button id="another-task" onPress={create}>{t('result.else.task')}</Button>}
      </Row>
    </>
  );
}

function Read({ view }) {
  const { t } = useInterface();
  return (
    <>
      <Words>{t('result.intro', { version: view.version, commit: view.commit })}</Words>
      <Words quiet>{t(CHECKS[view.checks], { commit: view.commit })}</Words>
      {PROOFS_SAID[view.proofs] && <Message id="result-proofs" tone="unmeasured">{t(PROOFS_SAID[view.proofs])}</Message>}
      <StoodIn stoodIn={view.stoodIn} />
      {view.conditions.map((one) => <Condition key={one.id} one={one} commit={view.commit} />)}
      <Words strong>{t('result.files')}</Words>
      <Words quiet>{t(`result.files.${['not-read', 'not-compared'].includes(view.files) ? view.files : 'no-list'}`)}</Words>
      {view.changed.map((file) => <Words key={file} small>{file}</Words>)}
      <SomethingElse />
    </>
  );
}

export default function Result({ taskId }) {
  const { t, state, session } = useInterface();
  const view = state.result?.id === taskId ? state.result.view : null;
  useEffect(() => { session.readResult(taskId); }, [session, taskId, state.project?.path]);
  if (!view) return <Loading title={t('result.reading')} />;
  return (
    <>
      {view.state === 'read' && <Read view={view} />}
      {view.state === 'failed' && <Message id="result-error" tone="warning">{t(`error.${view.error}`)}</Message>}
      {STOPPED[view.state] && <Message id="result-stopped" tone="unmeasured">{t(STOPPED[view.state])}</Message>}
      <Button id="read-result" onPress={() => session.readResult(taskId)}>{t('result.again')}</Button>
    </>
  );
}
