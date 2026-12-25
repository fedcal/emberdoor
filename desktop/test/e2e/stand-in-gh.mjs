/** A `gh` for the app of a test, first on its PATH: the real one would ask with the account of who runs the test. */
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ANSWERS, printed } from '../github.mjs';

const fileOf = (s) => path.join(s.home, 'bin', 'gh');

/** It answers as the platform would for the invented project, after `wait` milliseconds, and writes down what it was asked. */
export async function answerAsPlatform(s, { changes = {}, wait = 0 } = {}) {
  const answers = Object.fromEntries(Object.entries({ ...ANSWERS, ...changes }).map(([asked, body]) => [asked, printed(200, body)]));
  const program = `#!${process.execPath}
const { appendFileSync } = require('node:fs');
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(path.join(s.home, 'gh.txt'))}, JSON.stringify(args) + '\\n');
const { code, stdout, stderr } = ${JSON.stringify(answers)}[args.at(-1)] ?? ${JSON.stringify(printed(404, { message: 'Not Found' }))};
setTimeout(() => { process.stdout.write(stdout); process.stderr.write(stderr); process.exitCode = code; }, ${wait});
`;
  await writeFile(fileOf(s), program, { mode: 0o755 });
}

/** It says that nobody is signed in, with the code that the real one has for it. */
export const refuseEverybody = (s) => writeFile(fileOf(s), '#!/bin/sh\nexit 4\n', { mode: 0o755 });
export const takeAway = (s) => rm(fileOf(s), { force: true });
