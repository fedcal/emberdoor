/** The pages of the connection to Jira by themselves, drawn whether or not the switches are on: `view` is the part whose page it is. */
import { renderToStaticMarkup } from 'react-dom/server';
import { PageFrame } from '../../src/ui/frame.jsx';
import { InterfaceContext } from '../../src/ui/platform.mjs';
import { lookFor } from '../../src/ui/theme.mjs';
import Connect from '../../src/parts/connect/screen.jsx';
import Jira from '../../src/parts/jira/screen.jsx';
import jiraWords from '../../src/parts/jira/words.mjs';
import task from '../../src/parts/task/part.mjs';
import { strictTranslator } from '../strict-texts.mjs';

const nothing = () => null;
const platform = {
  semantics: () => ({}), focus() {}, useLess: () => ({ contrast: false, transparency: false, motion: false }), Select: nothing, Icon: nothing, Light: nothing, glass: nothing, enter() {}, monospace: 'monospace', useWindowState: () => ({ zoom: 100, zooms: [100], fullScreen: false }),
  Radio: ({ checked }) => <x-radio data-checked={String(checked)} />,
};

/** The texts of the part and of the tasks, then those of the app. All are strict. */
function translatorIn(language) {
  const [shared, own] = [strictTranslator(language), { ...task.words[language], ...jiraWords[language] }];
  return (key, values = {}) => {
    if (!Object.hasOwn(own, key)) return shared(key, values);
    const said = own[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
    if (/\{\w+\}/.test(said)) throw new Error(`${key} was not given ${said}`);
    return said;
  };
}

export function draw({ session, parts, view }) {
  const state = { ...session.getState(), example: false };
  const look = lookFor({ dark: false, width: 1280, settings: state.settings, less: platform.useLess() });
  const part = parts.find(({ id }) => id === view);
  const t = translatorIn(state.settings.language);
  const { title, lead } = part.heading(state);
  const value = { platform, session: { closeNotice() {}, openAddress() {}, ...session }, state: { ...state, version: '' }, t, parts, screens: {}, ...look };
  const Screen = view === 'connect' ? Connect : Jira;
  return renderToStaticMarkup(<InterfaceContext.Provider value={value}><PageFrame title={t(...title)} lead={lead && t(...lead)}><Screen /></PageFrame></InterfaceContext.Provider>);
}
