/** The page of a task by itself, with the panels that a test brings: it is drawn whether or not the switches are on. */
import { renderToStaticMarkup } from 'react-dom/server';
import { Text } from 'react-native';
import { PageFrame } from '../../src/ui/frame.jsx';
import { InterfaceContext } from '../../src/ui/platform.mjs';
import { lookFor } from '../../src/ui/theme.mjs';
import TaskScreen from '../../src/parts/task/screen.jsx';
import { strictTranslator } from '../strict-texts.mjs';

/** The texts of the parts that are given, then those of the app. Both are strict. */
function translatorWith(parts, language) {
  const shared = strictTranslator(language);
  const own = Object.assign({}, ...parts.map(({ words }) => words[language]));
  return (key, values = {}) => {
    if (!Object.hasOwn(own, key)) return shared(key, values);
    const said = own[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
    const empty = /\{\w+\}/.exec(said);
    if (empty) throw new Error(`${key} was not given ${empty[0]}`);
    return said;
  };
}

export const said = (text) => <Text>{text}</Text>;

export function drawTask({ platform, session, parts, screens, ...more }) {
  const state = { ...session.getState(), example: false, ...more };
  const look = lookFor({ dark: false, width: 1280, settings: state.settings, less: platform.useLess() });
  const t = translatorWith(parts, state.settings.language);
  const { title, lead } = parts.find(({ id }) => id === 'task').heading(state);
  // The foot and the navigation are drawn with no part in them: what they show is not what is looked at here.
  const value = { platform, session: { closeNotice() {}, openAddress() {}, ...session }, state: { ...state, version: '' }, t, parts, screens, ...look };
  return renderToStaticMarkup(<InterfaceContext.Provider value={value}><PageFrame title={t(...title)} lead={lead && t(...lead)}><TaskScreen /></PageFrame></InterfaceContext.Provider>);
}
