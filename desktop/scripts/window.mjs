#!/usr/bin/env node
/**
 * Puts the window together in build/window/: the interface and what it needs in one script, with
 * react-native-web standing in for react-native. `packagesInside` lists what ended up in it, which is
 * what the notices have to cover.
 */
import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { NAMES } from '../src/core/identity.mjs';
import { EMPTY_LIST, idsOf, isLeftOut, LIST_FILES, SWITCHES } from '../src/core/switches.mjs';
import { ON, SWITCHED } from '../src/parts/index.mjs';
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

/**
 * The switches are built into the window: the list of one that is off is read as empty, so nothing of its parts gets
 * in, and the file of the switches as what holds in this build. The bundler names a file by its real path, so `src`
 * is taken by that one too; a file that was to be replaced and was not asked for stops the build.
 */
export function switched(folder, on) {
  // The system's own answer: on Windows it also spells out a short name (RUNNER~1), as the bundler does.
  const src = realpathSync.native(folder);
  const read = new Map(SWITCHES.filter((name) => !on[name]).map((name) => [path.join(src, LIST_FILES[name]), { code: EMPTY_LIST }]));
  read.set(path.join(src, 'data', 'switches.json'), { code: JSON.stringify({ format: 1, ...on }), moduleType: 'json' });
  const served = new Set();
  return {
    name: 'switches',
    load(id) {
      if (!read.has(id)) return null;
      served.add(id);
      return read.get(id);
    },
    buildEnd(error) {
      const missed = [...read.keys()].filter((file) => !served.has(file));
      if (!error && missed.length > 0) this.error(`the switches were not built in: nothing asked for ${missed.join(', ')}`);
    },
  };
}

/** The files under `src` that are in the script although a switch that is off holds them. */
export const leftInside = (src, modules, on, ids) => Object.entries(modules).filter(([, one]) => one.renderedLength > 0)
  .map(([file]) => `/src/${path.relative(realpathSync.native(src), file).split(path.sep).join('/')}`).filter((file) => isLeftOut(file, on, ids));

export async function buildWindow(on = ON) {
  const src = path.join(APP, 'src');
  rmSync(path.join(APP, 'build'), { recursive: true, force: true });
  mkdirSync(WINDOW, { recursive: true });
  const bundle = await rolldown({
    input: path.join(src, 'web', 'main.jsx'), platform: 'browser', onLog, plugins: [switched(src, on)],
    resolve: { alias: { 'react-native': 'react-native-web' } },
    transform: { define: { 'process.env.NODE_ENV': '"production"' } },
  });
  const { output } = await bundle.write({ file: path.join(WINDOW, 'app.js'), format: 'esm', minify: true, codeSplitting: false,
    // Marks for a bundler, which mean nothing once it has run: thousands of them. The licences stay.
    comments: { annotation: false },
  });
  await bundle.close();
  if (output.length !== 1) throw new Error(`expected one file, got ${output.length}`);
  const unwanted = leftInside(src, output[0].modules, on, idsOf(SWITCHED));
  if (unwanted.length > 0) throw new Error(`a switch that is off holds what got into the window: ${unwanted.join(', ')}`);
  const names = [...new Set(Object.entries(output[0].modules).filter(([, m]) => m.renderedLength > 0).map(([file]) => PACKAGE.exec(file)?.[1].replaceAll('\\', '/')).filter(Boolean))].sort();
  writeFileSync(LIST, `${JSON.stringify(names)}\n`);
  // For packaging, which takes a window built with the committed switches only.
  writeFileSync(path.join(APP, 'build', 'switches.json'), `${JSON.stringify({ format: 1, ...on })}\n`);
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
