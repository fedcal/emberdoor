import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pressable, Text, View } from 'react-native';
import { loadScreens } from '../../src/core/part.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { strictTranslator } from '../strict-texts.mjs';
import { App } from '../../src/ui/app.jsx';
import { drawTask as drawTaskOn } from './task.jsx';

/** What the person asked the system for. A test changes it, to draw every look. */
export const less = { contrast: false, transparency: false, motion: false };
export { size } from 'react-native';

/** A second adapter, with only what React Native has on every platform. */
const nativePlatform = (ask) => ({
  ask,
  listen() {},
  semantics: ({ language }) => ({ accessibilityLanguage: language }),
  focus() {},
  Select: ({ id, options, onChange }) => <View id={id} role="group">{options.map((o) => <Pressable key={o.value} role="button" onPress={() => onChange(o.value)}><Text>{o.text}</Text></Pressable>)}</View>,
  describe() {},
  Radio: ({ id, checked, onPick }) => <Pressable id={id} role="radio" aria-checked={checked} onPress={onPick} />,
  Icon: () => null,
  Drawing: () => null,
  useDrawings: () => null,
  Light: () => null,
  glass: () => null,
  enter() {},
  useLess: () => less,
  useWindowState: () => ({ zoom: 100, zooms: [100], fullScreen: false }),
  changeWindow() {},
  monospace: 'monospace',
});

const screens = await loadScreens(PARTS);
export const draw = (session, ask) => renderToStaticMarkup(<App session={session} platform={nativePlatform(ask)} parts={PARTS} screens={screens} translate={strictTranslator} />);
export const drawRaw = (children) => renderToStaticMarkup(createElement(View, null, children));
export { nativePlatform };
export { said } from './task.jsx';
export const drawTask = (given) => drawTaskOn({ platform: nativePlatform(() => {}), ...given });
export const drawWrong = (props) => renderToStaticMarkup(createElement(View, props));
