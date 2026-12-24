/**
 * Status markers (ROADMAP §2.5, M11). Node standard library only.
 *
 *   checkStatusMarkers({ root })  every plugins/<p>/.claude-plugin/plugin.json declares
 *                                 metadata.emberdoor.status as "stable" or "incubating"; an
 *                                 incubating plugin's marketplace description starts with
 *                                 "[incubating]" and its manifest keeps defaultEnabled false; a
 *                                 stable plugin's description does not carry the prefix.
 *
 * Returns the drift-gate shape used by scripts/validate-assets.mjs:
 *   { status: 'clean' | 'drift' | 'unmeasured', errors, unmeasured, pluginsChecked, counts }.
 * A manifest or marketplace that cannot be read is 'unmeasured', which the caller fails.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';

export const STATUSES = Object.freeze(['incubating', 'stable']);
export const INCUBATING_PREFIX = '[incubating]';

const readJson = (file) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return undefined; }
};

function checkOne(name, manifest, entry, errors) {
  const where = `plugins/${name}/.claude-plugin/plugin.json`;
  const status = manifest?.metadata?.emberdoor?.status;
  if (status === undefined) { errors.push(`${where}: missing metadata.emberdoor.status (ROADMAP §2.5: "stable" or "incubating")`); return null; }
  if (!STATUSES.includes(status)) { errors.push(`${where}: metadata.emberdoor.status ${JSON.stringify(status)} must be one of ${STATUSES.join(', ')}`); return null; }
  const description = typeof entry?.description === 'string' ? entry.description : '';
  if (status === 'incubating') {
    if (!entry && entry !== null) errors.push(`${where}: incubating plugin "${name}" is not listed in marketplace.json`);
    else if (entry && !description.startsWith(INCUBATING_PREFIX)) errors.push(`.claude-plugin/marketplace.json: plugin "${name}" is incubating, so its description must start with "${INCUBATING_PREFIX}"`);
    if (manifest.defaultEnabled !== false) errors.push(`${where}: incubating plugin "${name}" must keep defaultEnabled: false`);
  } else if (description.startsWith(INCUBATING_PREFIX)) {
    errors.push(`.claude-plugin/marketplace.json: plugin "${name}" is stable but its marketplace description starts with "${INCUBATING_PREFIX}"`);
  }
  return status;
}

export function checkStatusMarkers({ root }) {
  const errors = [];
  const unmeasured = [];
  const counts = { stable: 0, incubating: 0 };
  const pluginsDir = path.join(root, 'plugins');
  const marketplace = readJson(path.join(root, '.claude-plugin', 'marketplace.json'));
  if (!marketplace || !Array.isArray(marketplace.plugins)) unmeasured.push('.claude-plugin/marketplace.json is missing or has no plugins[]');
  const names = fs.existsSync(pluginsDir) ? pluginFolders(pluginsDir) : [];
  if (names.length === 0) unmeasured.push('no plugin directories under plugins/');
  let pluginsChecked = 0;
  for (const name of names) {
    const manifest = readJson(path.join(pluginsDir, name, '.claude-plugin', 'plugin.json'));
    if (!manifest || typeof manifest !== 'object') { unmeasured.push(`plugins/${name}/.claude-plugin/plugin.json cannot be read`); continue; }
    pluginsChecked += 1;
    // null: the marketplace could not be read, so membership is unmeasured rather than an error.
    const entry = Array.isArray(marketplace?.plugins) ? marketplace.plugins.find((p) => p?.name === name) : null;
    const status = checkOne(name, manifest, entry, errors);
    if (status) counts[status] += 1;
  }
  const status = errors.length ? 'drift' : unmeasured.length ? 'unmeasured' : 'clean';
  return { status, errors, unmeasured, pluginsChecked, counts };
}
