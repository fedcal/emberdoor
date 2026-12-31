#!/usr/bin/env node
/**
 * Rewrites plugins/emberdoor-dev/references/react-advisories.json from the GitHub Advisory Database:
 * every reviewed, not withdrawn, critical or high advisory of `next` and of the React Server Components
 * packages. Maintainer tool: it needs `gh` and the network. A range it cannot read stops it, so the
 * table is never written with a hole.
 *
 *   node scripts/refresh-react-advisories.mjs
 */

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../plugins/emberdoor-dev/references/react-advisories.json', import.meta.url));
const PACKAGES = ['next', 'react-server-dom-webpack', 'react-server-dom-parcel', 'react-server-dom-turbopack'];
const SEVERITIES = ['critical', 'high'];
/** How long a table is taken as current: Emberdoor's choice. */
const DAYS = 30;

const query = (name) => `advisories?type=reviewed&ecosystem=npm&affects=${name}&per_page=100`;

function fetched(name) {
  const out = execFileSync('gh', ['api', '--paginate', '--slurp', query(name)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out).flat().filter((a) => !a.withdrawn_at && SEVERITIES.includes(a.severity));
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

const byId = new Map();
for (const name of PACKAGES) {
  for (const a of fetched(name)) {
    const ranges = a.vulnerabilities.filter((v) => v.package.ecosystem === 'npm' && v.package.name === name).map(range);
    if (!ranges.length) continue;
    const held = byId.get(a.ghsa_id) ?? { id: a.ghsa_id, severity: a.severity, published: a.published_at.slice(0, 10), title: a.summary.trim(), ranges: {} };
    byId.set(a.ghsa_id, { ...held, ranges: { ...held.ranges, [name]: ranges } });
  }
}

const advisories = [...byId.values()].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)
  || b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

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
