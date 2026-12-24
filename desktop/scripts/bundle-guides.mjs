#!/usr/bin/env node
/**
 * Copies the integration guides into the app, after reading them as the app will. The copy is not
 * tracked by git: the one source is plugins/foundry-core/data/integrations.json. Without that file there
 * is no copy, and the page of the app says that the guides could not be read. There is no sample in the app.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readGuides } from '../src/core/guides.mjs';

const SOURCE = process.argv[2] ?? fileURLToPath(new URL('../../plugins/foundry-core/data/integrations.json', import.meta.url));
const COPY = fileURLToPath(new URL('../src/data/guides.json', import.meta.url));

if (existsSync(SOURCE)) {
  const text = readFileSync(SOURCE, 'utf8');
  const { guides, fixture, newer } = readGuides(JSON.parse(text));
  if (fixture) throw new Error('the source of the guides is a sample');
  writeFileSync(COPY, text);
  console.log(newer ? 'guides: the shared file has a version this app does not know, and the window will say so' : `guides: ${guides.length}, from the shared file`);
} else {
  rmSync(COPY, { force: true });
  console.log('guides: none. plugins/foundry-core/data/integrations.json does not exist here');
}
