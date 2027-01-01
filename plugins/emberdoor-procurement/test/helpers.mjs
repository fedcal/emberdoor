/** A throwaway project on disk, and the shipped `emberdoor register check` run over it. */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.dirname(PLUGIN);
const CLI = path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
export const description = (id, plugin = path.basename(PLUGIN)) => JSON.parse(fs.readFileSync(path.join(PLUGINS, plugin, 'registers', id.endsWith('.json') ? id : `${id}.json`), 'utf8'));

/** rows { registerId: rows[] }, files { path: text, or null to leave it out }, config: .emberdoor/config.json */
export function project({ rows = {}, files = {}, config = {} }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-register-'));
  made.push(root);
  const put = (rel, text) => {
    const file = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  put('.emberdoor/config.json', JSON.stringify(config));
  for (const [id, r] of Object.entries(rows)) put(`.emberdoor/registers/${id}.json`, JSON.stringify({ register: id, rows: r }));
  for (const [rel, text] of Object.entries(files)) if (text !== null) put(rel, text);
  return {
    root,
    /** A script of this plugin, run in the project: { code, findings, unmeasured, facts }. */
    script(name, ...argv) {
      const run = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', name), ...argv, '--json'], { cwd: root, encoding: 'utf8' });
      try { return { ...JSON.parse(run.stdout), code: run.status }; } catch { throw new Error(`exit ${run.status}: ${run.stdout}${run.stderr}`); }
    },
    check(id, on = '2026-12-24') {
      const run = spawnSync(process.execPath, [CLI, 'register', 'check', id, '--on', on, '--json', '--plugins-dir', PLUGINS],
        { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
      let results;
      try { results = JSON.parse(run.stdout); } catch { throw new Error(`exit ${run.status}: ${run.stdout}${run.stderr}`); }
      return { ...results[0], code: run.status };
    },
  };
}
