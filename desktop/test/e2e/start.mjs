/** What the window tests start the app with, what they say when it does not start, and how they end one that does not leave. */
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { pathsOf } from '../../src/computer/environment.mjs';

/** Why a test that needs an answer from `claude` or `gh` is not measured on Windows, and `false` elsewhere. */
export const NO_STAND_IN = process.platform === 'win32' && 'not measured on Windows: the stand-in is a shell script, which the system does not start';

/**
 * On Windows playwright-core gives the words to a shell on one line, each in quotes, and does nothing about a backslash
 * before a quote: the quote is then a letter, and the word goes on into the next ones. Read in its version 1.66.1.
 */
const arrivesWhole = (word) => !word.includes('"') && !word.endsWith('\\');

/**
 * The words after the program: `code` is the folder or the archive of the app, and `quiet` what is loaded before it.
 * The mock keychain keeps macOS from asking about a keychain that a temporary home does not have.
 */
export function wordsFor({ code, quiet = null, platform = process.platform }) {
  const words = [...(quiet ? ['-r', quiet] : []), pathsOf(platform).resolve(code), '--use-mock-keychain', '--lang=en-US', ...(platform === 'linux' ? ['--ozone-platform=x11'] : [])];
  const broken = platform === 'win32' ? words.find((word) => !arrivesWhole(word)) : undefined;
  if (broken !== undefined) throw new Error(`this word would not reach the app whole on Windows: ${broken}`);
  return words;
}

const SECRET = /TOKEN|KEY|SECRET|PASSW|CREDENTIAL|AUTH/i;
const LEAST = 8;
/** The text with the name of a variable where the value of one that may be a secret was. */
export const withoutSecrets = (text, env) => Object.entries(env)
  .filter(([name, value]) => SECRET.test(name) && typeof value === 'string' && value.length >= LEAST)
  .reduce((clean, [name, value]) => clean.replaceAll(value, `<${name}>`), text);

/** The debugger's own lines, which are there at every start. */
const USUAL = /^(?:Debugger |DevTools listening|For help, see)/;

/**
 * The error of a start that failed, put in order: how the app ended, what it wrote itself, and the words it was given.
 * On Windows the code is that of the shell around the app, which repeats the app's unless it was stopped first.
 */
export function whyNotStarted(error, env) {
  const lines = stripVTControlCharacters(error.message).split('\n');
  const found = (pattern) => lines.map((line) => pattern.exec(line)).filter(Boolean);
  const [ended] = found(/<process did exit: exitCode=([^,]+), signal=([^>]+)>/);
  const [started] = found(/<launching> (.+)$/);
  const wrote = found(/\[pid=\d+\]\[(?:err|out)\] ?(.*)$/).map(([, line]) => line).filter((line) => line && !USUAL.test(line));
  return new Error(withoutSecrets([
    `the app did not start: ${lines[0]}`,
    `the app: ${ended ? `ended with code ${ended[1]}, signal ${ended[2] === 'null' ? 'none' : ended[2]}` : 'how it ended is not known'}`,
    `it wrote: ${wrote.join('\n') || 'nothing'}`,
    `started with: ${started?.[1] ?? 'not known'}`,
  ].join('\n'), env));
}

/** Stops this one process and, on Windows, what it started: there it is the shell, and the app is under it. */
export function endApp(child) {
  if (process.platform !== 'win32') { child.kill('SIGKILL'); return; }
  const tree = spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 30_000 });
  // One that could not be asked, or that did not answer in time: at least the process that was started ends.
  if (tree.status !== 0) child.kill('SIGKILL');
}
