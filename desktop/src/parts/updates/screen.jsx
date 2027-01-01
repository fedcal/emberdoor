/** Updates: what was found, the person's two choices, and the buttons. The release notes are shown as plain text. */
import { isWorking } from '../../core/session.mjs';
import { spokenVersion } from '../../core/update/version.mjs';
import { when } from '../../core/when.mjs';
import { Button, Choice, Loading, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The version inside a sentence: "0.1.0", or "0.1.0, preview 2". */
const inWords = (t, version) => { const spoken = spokenVersion(version); return spoken.preview ? t('updates.spoken.preview', spoken) : spoken.number; };

function Found({ updates }) {
  const { t, state } = useInterface();
  const { language } = state.settings;
  const { phase, reason, version, notes, asOf } = updates;
  const key = ['off', 'failed', 'blocked'].includes(phase) ? `updates.${phase}.${reason}` : `updates.phase.${phase}`;
  const said = t(key, { version: inWords(t, version), date: asOf && when(asOf, language) });
  // A download that the person's own question started already has its bar in the strip above the foot.
  const isLoading = phase === 'checking' || (phase === 'downloading' && !isWorking(state, 'updates.check'));
  return (
    <>
      {isLoading ? <Loading title={said} /> : <Words role="status">{said}</Words>}
      {updates.withdrawn && <Words tone="danger">{t('updates.withdrawn')}</Words>}
      {notes && <Words strong>{t('updates.notes', { version: inWords(t, version) })}</Words>}
      {notes && <Words>{notes[language] ?? notes.en}</Words>}
    </>
  );
}

function Choices({ updates: { enabled, channel } }) {
  const { t, session } = useInterface();
  const options = (name, values) => values.map((value) => ({ value, text: t(`updates.${name}.${value}`) }));
  return (
    <>
      <Choice name="updates-automatic" label={t('updates.automatic')} value={enabled ? 'yes' : 'no'} options={options('automatic', ['yes', 'no'])} onChange={(value) => session.changeUpdates({ enabled: value === 'yes' })} />
      <Choice name="updates-channel" label={t('updates.channel')} value={channel} options={options('channel', ['stable', 'beta'])} onChange={(value) => session.changeUpdates({ channel: value })} />
    </>
  );
}

export default function UpdatesPiece() {
  const { t, session, state: { updates, updateRefused } } = useInterface();
  if (!updates) return null;
  const { phase } = updates;
  const current = spokenVersion(updates.current);
  return (
    <Section id="updates" title={t('updates.title')}>
      <Words>{current.preview ? t('updates.installed.preview', current) : t('updates.installed', { version: current.number })}</Words>
      {/* What is asked is said only by a copy that looks: one that is off has no address it writes to. */}
      {phase !== 'off' && <Words quiet>{t(updates.asks?.downloads ? 'updates.what-is-sent' : 'updates.what-is-asked', updates.asks)}</Words>}
      <Found updates={updates} />
      {updateRefused && <Words tone="danger">{t(`updates.refused.${updateRefused}`)}</Words>}
      {phase !== 'off' && <Choices updates={updates} />}
      <Row>
        {phase !== 'off' && <Button id="updates-check" disabled={phase === 'checking' || phase === 'downloading'} onPress={session.checkForUpdates}>{t('updates.check')}</Button>}
        {phase === 'ready' && <Button id="updates-restart" primary starts="updates.restart" onPress={session.restartToUpdate}>{t('updates.restart')}</Button>}
        {phase === 'downloaded' && <Button id="updates-show" onPress={session.showUpdate}>{t('updates.show')}</Button>}
        <Button id="updates-page" onPress={session.openUpdatePage}>{t('updates.page')}</Button>
      </Row>
    </Section>
  );
}
