/**
 * A `gh` for the app of a test, first on its PATH: the real one would ask with the account of who runs the test. It has no
 * way to the network.
 *
 * What it answers is in one file for each slice, `gh/<part>.mjs`, joined once: `export default { [asked]: reply }`.
 *
 *   asked   the path, which the app always gives last; before it the method, unless it is GET: `PATCH repos/a/b/issues/1`
 *   reply   { body, code, headers, wait }: 200 at once unless it says otherwise. { ends: 1 } is a program that ends without
 *           any answer of the platform. A list of replies is given in turn, and the last one stays. With `fill`, the path of
 *           a file, `@fill` in the body is what that file has at that moment, and without the file the thing is not found
 *
 * Every answer has the time in `Date`, as those of the platform have.
 *
 * What nobody wrote an answer for is not found. In the home of the test, `gh.txt` has the arguments of each call, one list
 * for each line, and `gh-sent.txt` what was sent with `--input -`, as { asked, input }.
 */
import { readdirSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { joinOnce } from '../../src/core/part.mjs';
import { printed } from '../github.mjs';

const FOLDER = new URL('./gh/', import.meta.url);
const files = await Promise.all(readdirSync(FOLDER).filter((name) => name.endsWith('.mjs')).sort().map((name) => import(new URL(name, FOLDER).href)));
const OF_THE_SLICES = joinOnce('answer of gh', files.map((file) => file.default));

const fileOf = (s) => path.join(s.home, 'bin', 'gh');
const inTurn = (reply) => (Array.isArray(reply) ? reply : [reply]);
const asPrinted = (wait) => (reply) => ({ wait: reply.wait ?? wait, fill: reply.fill, ...(reply.ends ? { code: reply.ends, stdout: '', stderr: 'error connecting' } : printed(reply.code ?? 200, reply.body ?? '', reply.headers)) });

/** The program itself, written out whole: it runs apart from the test, and is given only texts. */
function program({ log, sent, replies, missing }) {
  const { appendFileSync, readFileSync } = require('node:fs');
  const args = process.argv.slice(2);
  const askedBy = (given) => { const at = given.findIndex((one) => one === '--method' || one === '-X'); const method = at < 0 ? 'GET' : given[at + 1]; return `${method === 'GET' ? '' : `${method} `}${given.at(-1)}`; };
  const asked = askedBy(args);
  appendFileSync(log, `${JSON.stringify(args)}\n`);
  if (args.includes('--input')) appendFileSync(sent, `${JSON.stringify({ asked, input: readFileSync(0, 'utf8') })}\n`);
  const times = readFileSync(log, 'utf8').trim().split('\n').filter((line) => askedBy(JSON.parse(line)) === asked).length;
  const turns = Object.hasOwn(replies, asked) ? replies[asked] : [missing];
  const turn = turns[Math.min(times, turns.length) - 1];
  const filled = () => { try { return { ...turn, stdout: turn.stdout.replaceAll('@fill', readFileSync(turn.fill, 'utf8').trim()) }; } catch { return missing; } };
  const { code, stdout: said, stderr, wait } = turn.fill ? filled() : turn;
  const stdout = said.replace('\r\n', () => `\r\nDate: ${new Date().toUTCString()}\r\n`);
  setTimeout(() => { process.stdout.write(stdout); process.stderr.write(stderr); process.exitCode = code; }, wait);
}

/** `changes` are other bodies, `answers` other whole replies, for this test alone. `wait` is for every answer that has none of its own. */
export async function answerAsPlatform(s, { changes = {}, answers = {}, wait = 0 } = {}) {
  const all = { ...OF_THE_SLICES, ...Object.fromEntries(Object.entries(changes).map(([asked, body]) => [asked, { body }])), ...answers };
  const given = {
    log: path.join(s.home, 'gh.txt'), sent: path.join(s.home, 'gh-sent.txt'), missing: asPrinted(wait)({ code: 404, body: { message: 'Not Found' } }),
    replies: Object.fromEntries(Object.entries(all).map(([asked, reply]) => [asked, inTurn(reply).map(asPrinted(wait))])),
  };
  await writeFile(fileOf(s), `#!${process.execPath}\n${program}\nprogram(${JSON.stringify(given)});\n`, { mode: 0o755 });
}

/** It says that nobody is signed in, with the code that the real one has for it. */
export const refuseEverybody = (s) => writeFile(fileOf(s), '#!/bin/sh\nexit 4\n', { mode: 0o755 });
export const takeAway = (s) => rm(fileOf(s), { force: true });
