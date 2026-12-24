/**
 * Where a project's configuration is kept: one file per project in the app's own data directory.
 *
 * It is deliberately not `.foundry/config.json`: that file switches Foundry's gates, and `foundry
 * doctor` reports keys no plugin declares. When the delivery cycle defines its own project file
 * (branch work/delivery-cycle), this module is the one that changes.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { emptyConfig, validateConfig } from '../core/config.mjs';
import { writeJson } from './files.mjs';

export function createProjectStore(directory) {
  const fileOf = (project) => path.join(directory, `${createHash('sha256').update(project).digest('hex').slice(0, 32)}.json`);

  /** `{ state: 'new' | 'saved' | 'unreadable', config }`. A damaged file is reported, not hidden. */
  async function load(project) {
    let text;
    try { text = await readFile(fileOf(project), 'utf8'); } catch (error) {
      return { state: error.code === 'ENOENT' ? 'new' : 'unreadable', config: emptyConfig() };
    }
    try {
      const { value } = validateConfig(JSON.parse(text).config);
      if (value) return { state: 'saved', config: value };
    } catch { /* reported below */ }
    return { state: 'unreadable', config: emptyConfig() };
  }

  /** `{ errors }`, empty when saved. A damaged file is kept beside the new one. */
  async function save(project, input) {
    const { value, errors } = validateConfig(input);
    if (!value) return { errors };
    const file = fileOf(project);
    if ((await load(project)).state === 'unreadable') await rename(file, `${file}.${randomUUID()}.unreadable`);
    await writeJson(file, { project, config: value });
    return { errors: [] };
  }

  return { load, save };
}
