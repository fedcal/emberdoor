import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pressable, Text, View } from 'react-native';
import { App } from '../../src/ui/app.jsx';

/** A second adapter, with only what React Native has on every platform. */
const nativePlatform = (ask) => ({
  ask,
  semantics: ({ language }) => ({ accessibilityLanguage: language }),
  focus() {},
  Select: ({ id, options, onChange }) => <View id={id} role="group">{options.map((o) => <Pressable key={o.value} role="button" onPress={() => onChange(o.value)}><Text>{o.text}</Text></Pressable>)}</View>,
  describe() {},
  useMoreContrast: () => true,
  useWindowState: () => ({ zoom: 125, zooms: [100, 125], fullScreen: true }),
  changeWindow() {},
  monospace: 'monospace',
});

export const draw = (session, ask) => renderToStaticMarkup(<App session={session} platform={nativePlatform(ask)} />);
export const drawRaw = (children) => renderToStaticMarkup(createElement(View, null, children));
export { nativePlatform };
export const drawWrong = (props) => renderToStaticMarkup(createElement(View, props));
