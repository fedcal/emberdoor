/** One setting of .emberdoor/config.json. Node standard library only. */
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './standards-catalogue.mjs';

/** { value } of a setting, for example "scale": undefined when nobody wrote it. { why } when the file cannot be read. */
export function setting(project, key) {
  const file = path.join(project.base, 'config.json');
  if (!fs.existsSync(file)) return {};
  const { value, why } = readJson(file);
  return why ? { why } : { value: key.split('.').reduce((v, k) => v?.[k], value) };
}
