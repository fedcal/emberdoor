/**
 * The whole interface: a header, one screen at a time, and a line that says what is going on.
 * It is given a session (src/core/session.mjs) and a platform (platform.mjs), and knows nothing else.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { VIEWS } from '../core/session.mjs';
import { translator } from '../locales/index.mjs';
import { ApprovalsScreen } from './approvals-screen.jsx';
import { COLOURS } from './colours.mjs';
import { ConfigScreen } from './config-screen.jsx';
import { ConnectScreen } from './connect-screen.jsx';
import { Button, Heading, Words } from './kit.jsx';
import { InterfaceContext, useInterface } from './platform.mjs';
import { ProjectScreen } from './project-screen.jsx';

const SCREENS = { project: ProjectScreen, connect: ConnectScreen, config: ConfigScreen, approvals: ApprovalsScreen };
const LANGUAGES = [{ value: 'en', text: 'English', language: 'en' }, { value: 'it', text: 'Italiano', language: 'it' }];

const styles = StyleSheet.create({
  window: { flex: 1 },
  page: { flex: 1 },
  header: { paddingVertical: 12, paddingHorizontal: 16, gap: 12, borderBottomWidth: 1 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 24, rowGap: 8 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 8, maxWidth: '100%' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  nav: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  main: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingTop: 24, paddingHorizontal: 16, paddingBottom: 48, gap: 24, alignItems: 'flex-start' },
  skip: { position: 'absolute', left: 8, top: -100, zIndex: 1, paddingVertical: 8, paddingHorizontal: 16 },
  skipShown: { top: 8 },
  status: { flexShrink: 0 },
  statusShown: { paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1 },
});

/** Light or dark, as chosen or as the system says, with more contrast when the person asked the system for it. */
function useColours(platform, theme) {
  const system = useColorScheme();
  const more = platform.useMoreContrast();
  const dark = (theme === 'system' ? system : theme) === 'dark';
  const roles = COLOURS[more ? (dark ? 'hc-dark' : 'hc') : (dark ? 'dark' : 'light')];
  return (role) => roles[role];
}

function SkipLink() {
  const { t, session, colour } = useInterface();
  const [shown, setShown] = useState(false);
  return (
    <Pressable role="link" id="skip" onPress={() => session.moveTo('title')} onFocus={() => setShown(true)} onBlur={() => setShown(false)}
      style={[styles.skip, shown && styles.skipShown, { backgroundColor: colour('surface-raised') }]}>
      <Text style={{ fontSize: 16, color: colour('text-link') }}>{t('app.skip')}</Text>
    </Pressable>
  );
}

function Preference({ name, options }) {
  const { t, session, state, platform, colour } = useInterface();
  return (
    <View style={styles.choice}>
      <Words id={`${name}-label`} label>{t(`app.${name}`)}</Words>
      <platform.Select id={name} labelledBy={`${name}-label`} value={state.settings[name]} options={options} onChange={(value) => session.changeSetting(name, value)} colour={colour} />
    </View>
  );
}

function Header() {
  const { t, session, state, platform, colour } = useInterface();
  return (
    <View role="banner" style={[styles.header, { backgroundColor: colour('surface-sunken'), borderBottomColor: colour('border-default') }]}>
      <View style={styles.bar}>
        <Words strong>{t('app.name')}</Words>
        <View style={styles.choices}>
          <Preference name="language" options={LANGUAGES} />
          <Preference name="theme" options={['system', 'light', 'dark'].map((value) => ({ value, text: t(`app.theme.${value}`) }))} />
        </View>
      </View>
      <View role="navigation" aria-label={t('app.views')} style={styles.nav}>
        {VIEWS.map((view) => {
          const current = view === state.view;
          const mark = current && { backgroundColor: colour('surface-selected'), borderColor: colour('border-selected') };
          return <Button key={view} id={`view-${view}`} plain meaning={{ current }} style={mark} onPress={() => session.show(view)}>{t(`${view}.view`)}</Button>;
        })}
      </View>
    </View>
  );
}

/** Always there, and empty when there is nothing to say: a reader announces a change, not a new element. */
function StatusLine() {
  const { t, state: { status }, colour } = useInterface();
  const look = status && [styles.statusShown, { backgroundColor: colour('surface-overlay'), borderTopColor: colour('border-strong') }];
  return <View role="status" id="status" aria-live="polite" style={[styles.status, look]}>{status && <Words>{t(status.key, status.values)}</Words>}</View>;
}

export function App({ session, platform }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const { language, theme } = state.settings;
  const colour = useColours(platform, theme);
  const t = translator(language);
  const title = t(`${state.view}.title`);
  const Screen = SCREENS[state.view];

  useEffect(() => { platform.describe({ title: `${title} - ${t('app.name')}`, language, theme, colour }); });
  useEffect(() => { if (state.focus) platform.focus(state.focus.id); }, [platform, state.focus]);

  if (!state.ready) return null;
  return (
    <InterfaceContext.Provider value={{ platform, session, state, t, colour }}>
      <View style={[styles.window, { backgroundColor: colour('surface-default') }]}>
        <ScrollView id="page" aria-busy={state.busy} style={styles.page} {...platform.semantics({ focusable: true })}>
          <SkipLink />
          <Header />
          <View role="main" style={styles.main}>
            <Heading level={1} id="title" focusable>{title}</Heading>
            <Screen />
          </View>
        </ScrollView>
        <StatusLine />
      </View>
    </InterfaceContext.Provider>
  );
}
