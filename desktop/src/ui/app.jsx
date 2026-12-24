/**
 * The whole interface: a frame and one screen at a time. It is given a session (src/core/session.mjs)
 * and a platform (platform.mjs), and knows nothing else.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';
import { translator } from '../locales/index.mjs';
import { AboutScreen } from './about-screen.jsx';
import { ApprovalsScreen } from './approvals-screen.jsx';
import { ConfigScreen } from './config-screen.jsx';
import { ConnectScreen } from './connect-screen.jsx';
import { ContributorsScreen } from './contributors-screen.jsx';
import { PageFrame } from './frame.jsx';
import { InterfaceContext } from './platform.mjs';
import { ProjectScreen } from './project-screen.jsx';
import { coloursFor } from './theme.mjs';

const SCREENS = { project: ProjectScreen, connect: ConnectScreen, config: ConfigScreen, approvals: ApprovalsScreen, contributors: ContributorsScreen, about: AboutScreen };

export function App({ session, platform }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const { language, theme } = state.settings;
  const system = useColorScheme();
  const colour = coloursFor({ dark: (theme === 'system' ? system : theme) === 'dark', more: platform.useMoreContrast() });
  const t = translator(language);
  const title = t(`${state.view}.title`);
  const Screen = SCREENS[state.view];

  useEffect(() => { platform.describe({ title: `${title} - ${t('app.name')}`, language, theme, colour }); });
  useEffect(() => { if (state.focus) platform.focus(state.focus.id); }, [platform, state.focus]);

  if (!state.ready) return null;
  return (
    <InterfaceContext.Provider value={{ platform, session, state, t, colour }}>
      <PageFrame title={title}><Screen /></PageFrame>
    </InterfaceContext.Provider>
  );
}
