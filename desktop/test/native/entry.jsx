import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pressable, Text, View } from 'react-native';
import { loadScreens } from '../../src/core/part.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { strictTranslator } from '../strict-texts.mjs';
import { App } from '../../src/ui/app.jsx';

/** A second adapter, with only what React Native has on every platform. */
const nativePlatform = (ask) => ({
  ask,
  listen() {},
  semantics: ({ language }) => ({ accessibilityLanguage: language }),
  focus() {},
  Select: ({ id, options, onChange }) => <View id={id} role="group">{options.map((o) => <Pressable key={o.value} role="button" onPress={() => onChange(o.value)}><Text>{o.text}</Text></Pressable>)}</View>,
  describe() {},
  useMoreContrast: () => true,
  useWindowState: () => ({ zoom: 100, zooms: [100], fullScreen: false }),
  changeWindow() {},
  monospace: 'monospace',
});

const screens = await loadScreens(PARTS);
export const draw = (session, ask) => renderToStaticMarkup(<App session={session} platform={nativePlatform(ask)} parts={PARTS} screens={screens} translate={strictTranslator} />);
export const drawRaw = (children) => renderToStaticMarkup(createElement(View, null, children));
export { nativePlatform };
export const drawWrong = (props) => renderToStaticMarkup(createElement(View, props));
