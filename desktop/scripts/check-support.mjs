#!/usr/bin/env node
/**
 * Whether the Electron this app is built with is still supported: the project supports its latest three stable
 * versions. The dates are those of its own schedule, kept in scripts/data/electron-support.json with where and when
 * they were read. They move, so a reading that is too old says nothing. `--write` reads them again, from the network.
 * Exit 0: supported. 1: out of the support window. 2: could not measure.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = new URL('data/electron-support.json', import.meta.url);
const MANIFEST = new URL('../package.json', import.meta.url);
/** A new major comes out every eight weeks: a reading older than that may miss what has changed. */
export const GOOD_FOR_DAYS = 56;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayOf = (text) => (/^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN);
const notMeasured = (why) => ({ exit: 2, said: `not measured: ${why}. Read the schedule again with \`node scripts/check-support.mjs --write\`` });

/** `version` is the Electron of package.json, `data` what the file holds, `now` a time in milliseconds. */
export function support(version, data, now) {
  const major = /^(\d+)\.\d+\.\d+/.exec(version ?? '')?.[1];
  const read = dayOf(data?.readOn);
  if (!major || !data?.source || !data.majors || Number.isNaN(read) || read > now) return notMeasured('the version or the dates cannot be read');
  const listed = data.majors[major];
  const ends = dayOf(listed?.endOfLife);
  // A version older than every one listed has ended whenever that reading was made.
  if (!listed && Number(major) < Math.min(...Object.keys(data.majors).map(Number))) return { exit: 1, said: `Electron ${version} is out of its support window: it is older than every version of the schedule` };
  if (Number.isNaN(ends)) return notMeasured(`the schedule read on ${data.readOn} has no end for Electron ${major}`);
  // An end that has passed stays passed: an old reading cannot turn it into a yes.
  if (now >= ends) return { exit: 1, said: `Electron ${version} is out of its support window since ${listed.endOfLife} (${data.source}, read on ${data.readOn})` };
  if (now - read > GOOD_FOR_DAYS * DAY_MS) return notMeasured(`the schedule was read on ${data.readOn}, more than ${GOOD_FOR_DAYS} days ago`);
  return { exit: 0, said: `Electron ${version} is supported until ${listed.endOfLife} (${data.source}, read on ${data.readOn})` };
}

async function readAgain(now) {
  const old = JSON.parse(readFileSync(DATA, 'utf8'));
  const answer = await fetch(old.source, { signal: AbortSignal.timeout(30_000) });
  if (!answer.ok) throw new Error(`${old.source} answered ${answer.status}`);
  const majors = Object.fromEntries((await answer.json())
    .map(({ version, stableDate, eolDate }) => [version.split('.')[0], { stable: stableDate, endOfLife: eolDate }])
    .filter(([major, one]) => Number(major) >= 41 && !Number.isNaN(dayOf(one.endOfLife)))
    .sort(([a], [b]) => Number(a) - Number(b)));
  if (Object.keys(majors).length === 0) throw new Error('the schedule names no version');
  writeFileSync(DATA, `${JSON.stringify({ ...old, readOn: new Date(now).toISOString().slice(0, 10), majors }, null, 2)}\n`);
}

async function main() {
  try {
    if (process.argv.includes('--write')) await readAgain(Date.now());
    const version = JSON.parse(readFileSync(MANIFEST, 'utf8')).devDependencies?.electron;
    return support(version, JSON.parse(readFileSync(DATA, 'utf8')), Date.now());
  } catch (error) {
    return notMeasured(error.message);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { exit, said } = await main();
  console[exit === 0 ? 'log' : 'error'](said);
  process.exitCode = exit;
}
