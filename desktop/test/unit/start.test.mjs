/** How the window tests start the app: words that arrive whole on every system, and a start that fails and says why. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { whyNotStarted, withoutSecrets, wordsFor } from '../e2e/start.mjs';

const FOLDERS = { win32: 'D:\\a\\app\\desktop\\', darwin: '/work/app/desktop/', linux: '/work/app/desktop/' };

/** What playwright-core 1.66.1 makes of the words on Windows: each in quotes, on one line, for a shell. No word here has a quote. */
const lineOf = (words) => words.map((word) => `"${word}"`).join(' ');

/**
 * What a Windows program reads in that line (CommandLineToArgvW): before a quote two backslashes are one, and one that is
 * left makes the quote a letter. Node.js for Windows read the same words in the same two lines.
 */
function wordsIn(line) {
  const words = [];
  let word = null;
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const slashes = /^\\*/.exec(line.slice(i))[0].length;
    if (slashes > 0) {
      const beforeQuote = line[i + slashes] === '"';
      word = (word ?? '') + '\\'.repeat(beforeQuote ? Math.floor(slashes / 2) : slashes);
      i += slashes - 1;
      if (beforeQuote && slashes % 2 === 1) { word += '"'; i += 1; }
    } else if (line[i] === '"') { quoted = !quoted; word ??= ''; } else if (line[i] === ' ' && !quoted) { if (word !== null) words.push(word); word = null; } else word = (word ?? '') + line[i];
  }
  return word === null ? words : [...words, word];
}

test('every word reaches the app whole, on Windows too, where a folder that ends with a backslash takes in the words after it', () => {
  assert.deepEqual(wordsIn(lineOf([FOLDERS.win32, '--one', '--two'])), ['D:\\a\\app\\desktop" --one --two'], 'this is how the first run on Windows failed');
  for (const [platform, code] of Object.entries(FOLDERS)) {
    const words = wordsFor({ code, quiet: 'quiet.cjs', platform });
    assert.deepEqual(wordsIn(lineOf(words)), words, platform);
    assert.deepEqual(words.slice(0, 3), ['-r', 'quiet.cjs', code.slice(0, -1)], platform);
    assert.equal(words.includes('--ozone-platform=x11'), platform === 'linux');
  }
  assert.ok(!wordsFor({ code: FOLDERS.win32, platform: 'win32' }).includes('-r'), 'a shown window needs nothing before the app');
});

test('a word that Windows would not pass on whole stops the test before the app starts', () => {
  assert.throws(() => wordsFor({ code: 'D:\\', platform: 'win32' }), /would not reach the app whole/);
  assert.throws(() => wordsFor({ code: 'D:\\a', quiet: 'q".cjs', platform: 'win32' }), /would not reach the app whole/);
});

/** As playwright-core 1.66.1 wrote it on Windows. */
const FAILED = ['electron.launch: Process failed to launch!', 'Call log:', '\u001b[2m  - <launching> "D:\\electron.exe" "-r" "D:\\quiet.cjs"\u001b[22m', '  - <launched> pid=4416', '  - [pid=4416][out]',
  '  - [pid=4416][err] Debugger listening on ws://127.0.0.1:50069/39d16ee4', '  - [pid=4416][err] For help, see: https://nodejs.org/learn/getting-started/debugging', '  - <ws connected> ws://127.0.0.1:50069/39d16ee4',
  '  - [pid=4416][err] Debugger attached.', '  - [pid=4416][err] error box: Error launching app', '  - [pid=4416][err] Unable to find Electron app at D:\\desktop', '  - [pid=4416] <kill>', '  - [pid=4416] <process did exit: exitCode=1, signal=null>'].join('\n');

test('a start that failed says how the app ended, what it wrote and what was started', () => {
  const said = whyNotStarted(new Error(FAILED), {}).message;
  assert.match(said, /^the app did not start: electron\.launch: Process failed to launch!\nthe app: ended with code 1, signal none\n/);
  assert.match(said, /it wrote: error box: Error launching app\nUnable to find Electron app at D:\\desktop\nstarted with: "D:\\electron\.exe" "-r" "D:\\quiet\.cjs"$/);
  assert.match(whyNotStarted(new Error('electron.launch: spawn ENOENT'), {}).message, /the app: how it ended is not known\nit wrote: nothing\nstarted with: not known$/);
});

test('no key, token or password of the environment is in what is told', () => {
  const env = { GITHUB_TOKEN: 'value-of-a-token', MY_PASSWORD: 'value-of-a-password', npm_config_key: 'short', EMPTY_KEY: '', HOME: '/home/someone', GONE_TOKEN: undefined };
  assert.equal(withoutSecrets('value-of-a-token value-of-a-password /home/someone value-of-a-token', env), '<GITHUB_TOKEN> <MY_PASSWORD> /home/someone <GITHUB_TOKEN>');
  assert.ok(!whyNotStarted(new Error(`${FAILED}\n  - [pid=1][err] value-of-a-token`), env).message.includes('value-of-a-token'));
});
