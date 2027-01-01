/**
 * The whole interface: a frame and one screen at a time. It is given a session (src/core/session.mjs), a
 * platform (platform.mjs), the parts and their screens (src/core/part.mjs), and knows nothing else.
 */
import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import { translator } from '../locales/index.mjs';
import { PageFrame } from './frame.jsx';
import { InterfaceContext } from './platform.mjs';
import { lookFor } from './theme.mjs';

export function App({ session, platform, parts, screens, translate = translator }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const { language, theme } = state.settings;
  const system = useColorScheme();
  const { width } = useWindowDimensions();
  const look = lookFor({ dark: (theme === 'system' ? system : theme) === 'dark', width, settings: state.settings, less: platform.useLess() });
  const t = translate(language);
  const { title, lead } = parts.find(({ id }) => id === state.view).heading(state);
  const name = t(...title);
  const Screen = screens[state.view];

  // Before the page is drawn, so that a new theme is never seen half done.
  useLayoutEffect(() => { platform.describe({ title: `${name} - ${t('app.name')}`, language, theme, moves: look.moves, surround: look.surround }); });
  useEffect(() => { if (state.focus) platform.focus(state.focus.id); }, [platform, state.focus]);

  if (!state.ready) return null;
  return (
    <InterfaceContext.Provider value={{ platform, session, state, t, parts, screens, ...look }}>
      <PageFrame title={name} lead={lead && t(...lead)}><Screen /></PageFrame>
    </InterfaceContext.Provider>
  );
}
