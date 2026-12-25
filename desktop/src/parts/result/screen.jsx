import { useEffect } from 'react';
import { View } from 'react-native';
import { Button, Message, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';

const STOPPED = Object.freeze({ gone: 'result.gone', 'no-analysis': 'result.no-analysis', absent: 'result.no-branch', 'no-repository': 'result.no-repository', unreadable: 'result.unreadable' });
const PROOFS_SAID = Object.freeze({ absent: 'result.proofs.absent', damaged: 'result.proofs.damaged', old: 'result.proofs.old' });
const CHECKS = Object.freeze({ green: 'result.checks.green', red: 'result.checks.red', none: 'result.checks.none' });

/** One condition: what may be said of it, which tests are named for it, and where that comes from. */
function Condition({ one, commit }) {
  const { t } = useInterface();
  return (
    <Line
      title={`${one.id}. ${one.text}`}
      under={(
        <View>
          <Words strong>{t(`result.outcome.${one.outcome}`)}</Words>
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
      <Words quiet>{t(view.files === 'not-read' ? 'result.files.not-read' : 'result.files.no-list')}</Words>
      {view.changed.map((file) => <Words key={file} small>{file}</Words>)}
    </>
  );
}

export default function Result({ taskId }) {
  const { t, state, session } = useInterface();
  const view = state.result?.id === taskId ? state.result.view : null;
  useEffect(() => { session.readResult(taskId); }, [session, taskId, state.project?.path]);
  if (!view) return <Words quiet>{t('result.reading')}</Words>;
  return (
    <>
      {view.state === 'read' && <Read view={view} />}
      {view.state === 'failed' && <Message id="result-error" tone="warning">{t(`error.${view.error}`)}</Message>}
      {STOPPED[view.state] && <Message id="result-stopped" tone="unmeasured">{t(STOPPED[view.state])}</Message>}
      <Button id="read-result" onPress={() => session.readResult(taskId)}>{t('result.again')}</Button>
    </>
  );
}
