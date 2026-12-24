/**
 * Updates: what was found, the person's two choices, and the buttons. It asks the app through the same
 * bridge as every screen; the release notes are shown as plain text.
 */
import { useEffect, useState } from 'react';
import { APP } from '../core/identity.mjs';
import { updateWords } from '../locales/updates.mjs';
import { Button, Choice, Row, Section, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';

const FOLLOW_MS = 2000;

function useUpdates(ask) {
  const [updates, setUpdates] = useState(null);
  const [refused, setRefused] = useState(null);
  const read = async () => { const reply = await ask('updates.read'); if (reply?.ok) setUpdates(reply.data); };
  useEffect(() => {
    read();
    const clock = setInterval(read, FOLLOW_MS);
    return () => clearInterval(clock);
  }, []);
  const act = async (command, input) => {
    const reply = await ask(command, input);
    setRefused(reply?.data?.refused ?? null);
    await read();
  };
  return { updates, refused, act };
}

function Found({ t, updates, language }) {
  const { phase, reason, version, notes } = updates;
  const key = ['off', 'failed', 'blocked'].includes(phase) ? `${phase}.${reason}` : `phase.${phase}`;
  return (
    <>
      <Words role="status">{t(key, { version })}</Words>
      {updates.withdrawn && <Words tone="danger">{t('withdrawn')}</Words>}
      {notes && <Words strong>{t('notes', { version })}</Words>}
      {notes && <Words>{notes[language] ?? notes.en}</Words>}
    </>
  );
}

export function UpdatesPanel() {
  const { platform, state } = useInterface();
  const { language } = state.settings;
  const t = updateWords(language);
  const { updates, refused, act } = useUpdates(platform.ask);
  if (!updates) return null;
  const { phase, enabled, channel } = updates;
  const change = (next) => act('updates.settings', { enabled, channel, ...next });
  const choices = (name, values) => values.map((value) => ({ value, text: t(`${name}.${value}`) }));
  return (
    <Section id="updates" title={t('title')}>
      <Words>{t('installed', { version: updates.current })}</Words>
      <Words quiet>{t('what-is-sent', { name: APP.name })}</Words>
      <Found t={t} updates={updates} language={language} />
      {refused && <Words tone="danger">{t(`refused.${refused}`)}</Words>}
      {phase !== 'off' && (
        <>
          <Choice name="updates-automatic" label={t('automatic')} value={enabled ? 'yes' : 'no'} options={choices('automatic', ['yes', 'no'])} onChange={(value) => change({ enabled: value === 'yes' })} />
          <Choice name="updates-channel" label={t('channel')} value={channel} options={choices('channel', ['stable', 'beta'])} onChange={(value) => change({ channel: value })} />
        </>
      )}
      <Row>
        {phase !== 'off' && <Button id="updates-check" disabled={phase === 'checking' || phase === 'downloading'} onPress={() => act('updates.check')}>{t('check')}</Button>}
        {phase === 'ready' && <Button id="updates-restart" primary disabled={state.busy} onPress={() => act('updates.restart', { unsaved: Boolean(state.unsaved) })}>{t('restart')}</Button>}
        {phase === 'downloaded' && <Button id="updates-show" onPress={() => act('updates.show')}>{t('show')}</Button>}
        <Button id="updates-page" onPress={() => act('updates.page')}>{t('page')}</Button>
      </Row>
    </Section>
  );
}
