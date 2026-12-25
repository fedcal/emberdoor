#!/usr/bin/env node
/**
 * Copies the list of contributors into the app, without what is not for showing, after reading it as the
 * app will. The copy is not tracked by git: the one source is scripts/data/contributors.json. Where that
 * file does not exist, the app keeps the fixture, which the window shows as an example.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { forTheApp, readContributors } from '../src/core/contributors.mjs';

export const SOURCE = fileURLToPath(new URL('../../scripts/data/contributors.json', import.meta.url));
const COPY = fileURLToPath(new URL('../src/data/contributors.json', import.meta.url));

/** The text of the copy, or null when the shared file is not here. */
export function copyOf(source) {
  if (!existsSync(source)) return null;
  const shown = forTheApp(JSON.parse(readFileSync(source, 'utf8')));
  if (readContributors(shown).fixture) throw new Error('the source of the contributors is a fixture');
  return `${JSON.stringify(shown, null, 2)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = copyOf(process.argv[2] ?? SOURCE);
  if (text) writeFileSync(COPY, text);
  else rmSync(COPY, { force: true });
  console.log(text ? 'contributors: from the shared file' : 'contributors: a fixture. scripts/data/contributors.json does not exist here');
}
