#!/usr/bin/env node
/**
 * Rewrites plugins/emberdoor-dev/references/react-advisories.json from the GitHub Advisory Database:
 * every reviewed, not withdrawn, critical or high advisory of `next` and of the React Server Components
 * packages. Maintainer tool: it needs `gh` and the network. A range it cannot read stops it, so the
 * table is never written with a hole. So does an answer that is not a list of advisories, a package
 * with none, or a table that lost more than a tenth of the advisories it held (withdrawals are rare:
 * a larger loss is read by a person, who deletes the old file to accept it).
 *
 *   node scripts/refresh-react-advisories.mjs
 */

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from './lib/entry.mjs';

const FILE = fileURLToPath(new URL('../plugins/emberdoor-dev/references/react-advisories.json', import.meta.url));
export const PACKAGES = ['next', 'react-server-dom-webpack', 'react-server-dom-parcel', 'react-server-dom-turbopack'];
const SEVERITIES = ['critical', 'high'];
/** How long a table is taken as current: Emberdoor's choice. */
const DAYS = 30;
/** The share of the held advisories a new table must still have: Emberdoor's choice. */
const KEPT = 0.9;

const query = (name) => `advisories?type=reviewed&ecosystem=npm&affects=${name}&per_page=100`;

function fetched(name) {
  const out = execFileSync('gh', ['api', '--paginate', '--slurp', query(name)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out);
}

/** The advisories of one package out of the pages `gh --slurp` answers with. */
function ofPackage(name, pages) {
  if (!Array.isArray(pages) || !pages.every((page) => Array.isArray(page) && page.every((a) => typeof a?.ghsa_id === 'string'))) {
    throw new Error(`refresh stopped: the answer for ${name} is not a list of advisories`);
  }
  const held = pages.flat().filter((a) => !a.withdrawn_at && SEVERITIES.includes(a.severity));
  if (!held.length) throw new Error(`refresh stopped: no critical or high advisory came back for ${name}`);
  return held;
}

/** [first affected, first fixed) from ">= a, < b", ">= a, <= b", "< b" or "= a" with its first patched. */
function range({ vulnerable_version_range: text, first_patched_version: patched }) {
  const bounds = Object.fromEntries(String(text).split(',').map((part) => {
    const m = /^\s*(>=|<=|<|=)\s*(\d+\.\d+\.\d+(?:-[\w.-]+)?)\s*$/.exec(part);
    if (!m) throw new Error(`cannot read the range "${text}"`);
    return [m[1], m[2]];
  }));
  const before = bounds['<'] ?? patched;
  if (!before) throw new Error(`the range "${text}" has no first fixed version`);
  return [bounds['>='] ?? bounds['='] ?? '0.0.0', before];
}

/** The rows of the table. `previous` is the number of advisories the held table has. */
export function advisoriesFrom(fetch, previous) {
  const byId = new Map();
  for (const name of PACKAGES) {
    for (const a of ofPackage(name, fetch(name))) {
      const ranges = a.vulnerabilities.filter((v) => v.package.ecosystem === 'npm' && v.package.name === name).map(range);
      if (!ranges.length) continue;
      const held = byId.get(a.ghsa_id) ?? { id: a.ghsa_id, severity: a.severity, published: a.published_at.slice(0, 10), title: a.summary.trim(), ranges: {} };
      byId.set(a.ghsa_id, { ...held, ranges: { ...held.ranges, [name]: ranges } });
    }
  }
  if (byId.size < previous * KEPT) throw new Error(`refresh stopped: ${byId.size} advisories where the table held ${previous}`);
  return [...byId.values()].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)
    || b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
}

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

function main() {
  if (process.argv.length > 2) {
    console.error(`unknown option: ${process.argv[2]} (this script takes none)`);
    process.exitCode = 2;
    return;
  }
  const previous = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')).advisories.length : 0;
  const advisories = advisoriesFrom(fetched, previous);
  const head = {
    kind: 'emberdoor.react-advisories',
    sources: PACKAGES.map((name) => `https://api.github.com/${query(name)}`),
    refresh: 'node scripts/refresh-react-advisories.mjs',
    checkedOn: day(0),
    expires: day(DAYS),
    note: `The critical and high advisories of these packages that the GitHub Advisory Database held on checkedOn, each range [first affected, first fixed). Medium and low ones are left out. The ${DAYS} days to \`expires\` are Emberdoor's choice: after them, a version outside these ranges cannot be called clear.`,
    packages: PACKAGES,
  };
  const lines = advisories.map((a) => `    ${JSON.stringify(a)}`).join(',\n');
  fs.writeFileSync(FILE, `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "advisories": [\n${lines}\n  ]\n}\n`);
  console.log(`${advisories.length} advisories written to ${FILE}`);
}

if (startedDirectly(import.meta.url)) main();
