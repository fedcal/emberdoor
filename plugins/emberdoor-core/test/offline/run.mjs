// The kernel suite with the network disabled (ROADMAP M89). Exit 0 the suite passed and asked for no
// socket, 1 it failed or a socket was asked for, 2 it was not run. With file arguments, only those are run.
//   node plugins/emberdoor-core/test/offline/run.mjs [test files...]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TESTS = path.join(HERE, '..');
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(TESTS).filter((f) => f.endsWith('.test.mjs')).map((f) => path.join(TESTS, f));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-offline-'));
const log = path.join(dir, 'sockets.log');
const preload = `--import=${pathToFileURL(path.join(HERE, 'no-network.mjs')).href}`;
const env = { ...process.env, EMBERDOOR_SOCKET_LOG: log, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} ${preload}`.trim() };
delete env.NODE_TEST_CONTEXT;
const run = spawnSync(process.execPath, ['--test', ...files], { env, stdio: 'inherit' });
const asked = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim() : '';
fs.rmSync(dir, { recursive: true, force: true });
if (asked) process.stderr.write(`a socket was asked for:\n${asked}\n`);
process.exitCode = run.status === null ? 2 : asked || run.status !== 0 ? 1 : 0;
