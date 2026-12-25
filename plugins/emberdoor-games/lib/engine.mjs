// Starts the engine and returns what it printed. The engine gets a temporary home folder, so the
// saved games and editor settings of this machine are not the ones it sees, and only a few
// environment variables, so that a project cannot read the tokens of the session.
// Where Godot looks for its folders on macOS and Windows was not measured with a real engine.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const MAX_OUTPUT = 16 * 1024 * 1024;
const GRACE_MS = 1000;
const PASSED_ON = ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'windir', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL'];

export function engineEnv(home, source = process.env) {
  const kept = Object.fromEntries(PASSED_ON.filter((k) => source[k] !== undefined).map((k) => [k, source[k]]));
  const at = (name) => path.join(home, name);
  return {
    ...kept,
    HOME: home,
    USERPROFILE: home,
    APPDATA: at('appdata'),
    LOCALAPPDATA: at('localappdata'),
    XDG_DATA_HOME: at('data'),
    XDG_CONFIG_HOME: at('config'),
    XDG_CACHE_HOME: at('cache'),
  };
}

export const withTempHome = async (work) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-games-'));
  try {
    return await work(home);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
};

/** A stand-in written in JavaScript is started with this Node, so that tests run on every system. */
const command = (engine, args) => (/\.m?js$/.test(engine) ? [process.execPath, [engine, ...args]] : [engine, args]);

export function runEngine(engine, args, { home, timeoutMs, maxOutput = MAX_OUTPUT }) {
  return new Promise((resolve) => {
    const [file, argv] = command(engine, args);
    const posix = process.platform !== 'win32';
    const chunks = [];
    let size = 0;
    let stopped = null;
    let child;
    const stop = (why) => {
      stopped ??= why;
      // Only the process this call started, and what it started in turn.
      try { if (posix) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { /* already gone */ }
    };
    try {
      child = spawn(file, argv, { env: engineEnv(home), stdio: ['ignore', 'pipe', 'pipe'], detached: posix, windowsHide: true });
    } catch (e) {
      resolve({ error: e.message, output: '' });
      return;
    }
    const timer = setTimeout(() => stop('timeout'), timeoutMs);
    const take = (chunk) => {
      size += chunk.length;
      if (size > maxOutput) stop('output');
      else chunks.push(chunk);
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', (e) => { clearTimeout(timer); resolve({ error: e.message, output: '' }); });
    let grace;
    const finish = (code, signal) => {
      clearTimeout(timer);
      clearTimeout(grace);
      // eslint-disable-next-line no-control-regex
      const output = Buffer.concat(chunks).toString('utf8').replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\r\n/g, '\n');
      resolve({ code, signal, output, timedOut: stopped === 'timeout', tooBig: stopped === 'output' });
    };
    // A process the engine left behind can hold the output open for as long as it lives.
    child.on('exit', (code, signal) => {
      grace = setTimeout(() => { child.stdout.destroy(); child.stderr.destroy(); finish(code, signal); }, GRACE_MS);
    });
    child.on('close', finish);
  });
}
