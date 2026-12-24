#!/usr/bin/env node
/**
 * Copies the integration guides into the app, after reading them as the app will. The copy is not
 * tracked by git: the one source is data/integrations.json of the kernel plugin. Without that file there
 * is no copy, and the page of the app says that the guides could not be read. There is no sample in the app.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FORMER, PRODUCT } from '../src/core/identity.mjs';
import { readGuides } from '../src/core/guides.mjs';
import { withPresentName } from './present-name.mjs';

const inPlugin = ({ plugin }) => fileURLToPath(new URL(`../../plugins/${plugin}/data/integrations.json`, import.meta.url));
const SOURCE = process.argv[2] ?? [PRODUCT, FORMER].map(inPlugin).find((file) => existsSync(file)) ?? inPlugin(PRODUCT);
const COPY = fileURLToPath(new URL('../src/data/guides.json', import.meta.url));

if (existsSync(SOURCE)) {
  const shared = withPresentName(JSON.parse(readFileSync(SOURCE, 'utf8')));
  const { guides, fixture, newer } = readGuides(shared);
  if (fixture) throw new Error('the source of the guides is a sample');
  writeFileSync(COPY, `${JSON.stringify(shared, null, 2)}\n`);
  console.log(newer ? 'guides: the shared file has a version this app does not know, and the window will say so' : `guides: ${guides.length}, from the shared file`);
} else {
  rmSync(COPY, { force: true });
  console.log(`guides: none. ${SOURCE} does not exist`);
}
