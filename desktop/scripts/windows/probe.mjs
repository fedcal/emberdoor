// Small programs without our code, run with Node for Windows: they say what the system under it does, so that a
// failing test can be told apart from a fault of Wine. Under Wine the file system underneath is still Linux.
import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, chmod, mkdir, mkdtemp, open, readFile, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const dir = await mkdtemp(path.join(os.tmpdir(), 'probe-'));
const at = (name) => path.join(dir, name);
const say = async (what, fn) => {
  try { console.log(`${what}: ${await fn()}`); } catch (error) { console.log(`${what}: ${error.code ?? error.message}`); }
};
const run = (file, args) => new Promise((resolve) => {
  try {
    execFile(file, args, { timeout: 30_000, shell: false }, (error, stdout) => resolve(error ? `error ${error.code}` : `ran, ${JSON.stringify(stdout.trim())}`));
  } catch (error) { resolve(`threw ${error.code}`); }
});

await writeFile(at('a'), 'old');
await say('rename over a file that is open', async () => {
  const held = await open(at('a'), 'r');
  try { await writeFile(at('b'), 'new'); await rename(at('b'), at('a')); return `done, now ${await readFile(at('a'), 'utf8')}`; } finally { await held.close(); }
});
await say('40 renames at once onto one file', async () => {
  const done = await Promise.allSettled(Array.from({ length: 40 }, async (_, i) => { await writeFile(at(`c${i}`), String(i)); await rename(at(`c${i}`), at('a')); }));
  const refused = done.filter((d) => d.status === 'rejected').map((d) => d.reason.code);
  return `${refused.length} refused ${[...new Set(refused)].join(' ')}`;
});
await say('a file with another case', async () => `found, ${await readFile(at('A'), 'utf8')}`);
await say('realpath of another case', async () => path.basename(await realpath(at('A'))));
await say('a file link', async () => { await symlink(at('a'), at('link'), 'file'); return await realpath(at('link')) === await realpath(at('a')) ? 'followed' : 'made, not followed'; });
await say('a junction', async () => { await mkdir(at('d')); await symlink(at('d'), at('j'), 'junction'); return await realpath(at('j')) === await realpath(at('d')) ? 'followed' : 'made, not followed'; });
await say('mode after chmod 600', async () => { await chmod(at('a'), 0o600); return ((await stat(at('a'))).mode & 0o777).toString(8); });
await say('X_OK on a text file', async () => { await access(at('a'), constants.X_OK); return 'allowed'; });
await writeFile(at('t.cmd'), '@echo off\r\necho hello\r\n');
await say('a .cmd started without a shell', () => run(at('t.cmd'), []));
await say('variables', () => `Path=${'Path' in process.env} PATH read=${Boolean(process.env.PATH)} path read=${Boolean(process.env.path)}`);
await say('delimiter and temporary folder', () => `${path.delimiter} ${os.tmpdir()}`);
await rm(dir, { recursive: true, force: true });
