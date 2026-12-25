/** The screens put together with the strict stand-in for React Native, in a folder that `remove` takes away. */
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { switched } from '../../scripts/window.mjs';
import { ON } from '../../src/parts/index.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));

export async function bundleScreens() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-native-'));
  const bundle = await rolldown({ input: at('./entry.jsx'), platform: 'node', resolve: { alias: { 'react-native': at('./react-native.mjs') } }, plugins: [switched(at('../../src'), ON)], onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'entry.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  return { drawing: await import(pathToFileURL(path.join(directory, 'entry.mjs')).href), remove: () => rm(directory, { recursive: true, force: true }) };
}

/** React Native stops the app when a text is outside a Text. */
export function textsOutsideText(markup) {
  const open = [];
  const found = [];
  for (const [, closing, tag, text] of markup.matchAll(/<(\/?)([\w-]+)[^>]*>([^<]*)/g)) {
    if (closing) open.pop(); else open.push(tag);
    if (text !== '' && open.at(-1) !== 'x-text') found.push(text);
  }
  return found;
}
