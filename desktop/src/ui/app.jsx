/**
 * The whole interface: a frame and one screen at a time. It is given a session (src/core/session.mjs), a
 * platform (platform.mjs), the parts and their screens (src/core/part.mjs), and knows nothing else.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';
import { translator } from '../locales/index.mjs';
import { PageFrame } from './frame.jsx';
import { InterfaceContext } from './platform.mjs';
import { coloursFor } from './theme.mjs';

export function App({ session, platform, parts, screens, translate = translator }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const { language, theme } = state.settings;
  const system = useColorScheme();
  const colour = coloursFor({ dark: (theme === 'system' ? system : theme) === 'dark', more: platform.useMoreContrast() });
  const t = translate(language);
  const title = t(`${state.view}.title`);
  const Screen = screens[state.view];

  useEffect(() => { platform.describe({ title: `${title} - ${t('app.name')}`, language, theme, colour }); });
  useEffect(() => { if (state.focus) platform.focus(state.focus.id); }, [platform, state.focus]);

  if (!state.ready) return null;
  return (
    <InterfaceContext.Provider value={{ platform, session, state, t, colour, parts, screens }}>
      <PageFrame title={title}><Screen /></PageFrame>
    </InterfaceContext.Provider>
  );
}
