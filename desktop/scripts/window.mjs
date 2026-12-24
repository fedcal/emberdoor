#!/usr/bin/env node
/**
 * Puts the window together in build/window/: the interface and what it needs in one script, with
 * react-native-web standing in for react-native. `packagesInside` lists what ended up in it, which is
 * what the notices have to cover.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { NAMES } from '../src/core/identity.mjs';
import { WINDOW_ICON } from './icons.mjs';

const APP = fileURLToPath(new URL('../', import.meta.url));
export const WINDOW = path.join(APP, 'build', 'window');
const LIST = path.join(APP, 'build', 'packages.json');
const PACKAGE = /[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/;

export const packagesInside = () => JSON.parse(readFileSync(LIST, 'utf8'));

/** Any warning stops the build, except one: a mark for servers that means nothing in a window. */
function onLog(level, log) {
  if (level === 'warn' && log.code !== 'MODULE_LEVEL_DIRECTIVE') throw new Error(log.message);
}

export async function buildWindow() {
  rmSync(path.join(APP, 'build'), { recursive: true, force: true });
  mkdirSync(WINDOW, { recursive: true });
  const bundle = await rolldown({
    input: path.join(APP, 'src', 'web', 'main.jsx'), platform: 'browser', onLog,
    resolve: { alias: { 'react-native': 'react-native-web' } },
    transform: { define: { 'process.env.NODE_ENV': '"production"' } },
  });
  const { output } = await bundle.write({ file: path.join(WINDOW, 'app.js'), format: 'esm', minify: true, codeSplitting: false });
  await bundle.close();
  if (output.length !== 1) throw new Error(`expected one file, got ${output.length}`);
  const names = [...new Set(Object.entries(output[0].modules).filter(([, m]) => m.renderedLength > 0).map(([file]) => PACKAGE.exec(file)?.[1].replaceAll('\\', '/')).filter(Boolean))].sort();
  writeFileSync(LIST, `${JSON.stringify(names)}\n`);
  const page = (file) => path.join(APP, 'src', 'web', file);
  cpSync(page('base.css'), path.join(WINDOW, 'base.css'));
  // Beside the window's own folder: the main process reads it, and the page cannot ask for it.
  cpSync(WINDOW_ICON, path.join(APP, 'build', 'icon.png'));
  writeFileSync(path.join(WINDOW, 'index.html'), readFileSync(page('index.html'), 'utf8').replace('%APP%', NAMES.app));
  return { bytes: output[0].code.length, names };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { bytes, names } = await buildWindow();
  console.log(`window: ${Math.round(bytes / 1024)} KiB, with ${names.join(', ')}`);
}
