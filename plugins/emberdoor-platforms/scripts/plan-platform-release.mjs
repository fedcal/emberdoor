#!/usr/bin/env node
/**
 * The plan for the vendor's next version: one retest for each customisation, before the day the vendor gives.
 *
 *   node plan-platform-release.mjs --release <name> [--out <plan.json>] [--root <project>]
 *
 * It reads two registers, `customisations` and `platform-retests`, and invents nothing: the release day, its page, the
 * owners and the days come from the rows. `--out` writes a plan.v1. Run `emberdoor register check platform-retests` first:
 * it judges the rows. This looks at what the rows cannot show: a customisation with no retest for this release, and code
 * or an integration whose test file does not name it. Exit 0: every customisation has its retest. 1: one has not; no plan
 * is written. 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

import { stateBase } from '../lib/state-folders.mjs';

const USAGE = 'usage: plan-platform-release.mjs --release <name> [--out <plan.json>] [--root <project>]';
const RUNS = ['extension-code', 'integration'];
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 300);
const unread = (s) => { console.error(`could not measure: ${oneLine(s)}`); return 2; };

function rowsOf(root, id) {
  const file = path.join(stateBase(root), 'registers', `${id}.json`);
  if (!fs.existsSync(file)) throw new Error(`the register ${id} is not there (it is read as JSON)`);
  const doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (doc?.register !== id || !Array.isArray(doc.rows)) throw new Error(`the register ${id} has no rows`);
  return doc.rows;
}

/** Does the test file exist, and does it name the customisation as a whole word? */
function tagged(root, file, id) {
  if (typeof file !== 'string' || !fs.existsSync(path.join(root, file))) return false;
  return fs.readFileSync(path.join(root, file), 'utf8').split(/[^\p{L}\p{N}_-]+/u).includes(id);
}

function problems(root, customisation, retest) {
  if (!retest) return [`${customisation.id} has no retest for this release`];
  if (!RUNS.includes(customisation.kind)) return [];
  return tagged(root, retest.testFile, customisation.id) ? [] : [`${customisation.id} is ${customisation.kind}: its retest ${retest.id} needs a test file that names ${customisation.id}`];
}

function planOf(release, retests) {
  const [{ releaseOn, vendorSource }] = retests;
  const tasks = retests.map((r) => ({ id: `retest-${r.customisation}`, description: oneLine(`Retest ${r.customisation} before ${r.dueBy}: ${r.test}`), agent: oneLine(r.owner) }));
  const gate = { command: 'emberdoor.mjs register check platform-retests', exitCode: 0, states: 'passed', releaseOn, vendorPage: vendorSource?.url, pageReadOn: vendorSource?.checkedOn };
  return { schema: 'plan.v1', producedBy: 'plan-platform-release', goal: oneLine(`Every customisation works with ${release} before ${releaseOn}`), waves: [{ id: 'retest', tasks, gate }], outOfScope: ['Whether to take the release, and its day: a person decides both.'] };
}

function main(argv) {
  const opt = Object.fromEntries(argv.map((a, i) => [a, argv[i + 1]]).filter((_, i) => i % 2 === 0));
  if (argv.length % 2 || !opt['--release'] || Object.keys(opt).some((k) => !['--release', '--out', '--root'].includes(k))) { console.error(USAGE); return 2; }
  const root = path.resolve(opt['--root'] ?? '.');
  const customisations = rowsOf(root, 'customisations');
  const retests = rowsOf(root, 'platform-retests').filter((r) => r?.release === opt['--release']);
  if (!customisations.length) return unread('no customisation is recorded');
  if (!retests.length) return unread(`no retest names the release ${opt['--release']}`);
  if (retests.some((r) => !r.vendorSource?.url || !r.vendorSource?.checkedOn || !r.releaseOn)) return unread('a retest does not say where the day of the release was read, and when');
  const found = customisations.flatMap((c) => problems(root, c, retests.find((r) => r.customisation === c.id)));
  for (const f of found) console.log(oneLine(f));
  if (found.length) return 1;
  if (opt['--out']) fs.writeFileSync(opt['--out'], `${JSON.stringify(planOf(opt['--release'], retests), null, 2)}\n`);
  const open = retests.filter((r) => r.state !== 'passed').length;
  console.log(oneLine(`${customisations.length} customisations, each with its retest; ${open} not passed yet. The day ${retests[0].releaseOn} is the vendor's, as read on ${retests[0].vendorSource.checkedOn}.`));
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e.code ? `a file cannot be read or written (${e.code})` : e instanceof SyntaxError ? 'a register is not JSON' : e.message); }
