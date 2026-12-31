/**
 * Supported Node.js lines, read from scripts/data/node-lts.json (ROADMAP M04). Node standard library only.
 *
 *   loadNodeLts      parse and validate the data file; throws a message that names the broken field.
 *   matrixOf         the CI matrix input: { node: ['22','24','26'], newest: '26' }.
 *   legsOf           the legs of the unit tests: [{ os, node, part, parts }], one for each part.
 *   floorOf          the oldest supported line, as a string. This is the documented floor.
 *   checkNodeFloor   every statement of the floor in the docs equals floorOf(), and the data has not expired.
 *
 * checkNodeFloor returns the same `{ status, errors, unmeasured }` shape as the counts gate.
 */

import fs from 'node:fs';
import path from 'node:path';

export const DATA_REL = 'scripts/data/node-lts.json';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = new Set(['active', 'maintenance']);

const fail = (msg) => { throw new Error(`${DATA_REL}: ${msg}`); };
const isDate = (v) => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** Parse and validate. A malformed file is an error, never a silent default. */
export function loadNodeLts(file) {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { fail(`cannot be read as JSON (${e.message})`); }
  if (typeof data.source !== 'string' || !data.source) fail('"source" is required');
  for (const key of ['retrieved', 'expires']) if (!isDate(data[key])) fail(`"${key}" must be a YYYY-MM-DD date`);
  if (!Array.isArray(data.lines) || data.lines.length === 0) fail('"lines" must be a non-empty array');
  const seen = new Set();
  for (const line of data.lines) {
    if (!/^\d+$/.test(String(line?.node))) fail(`line "${line?.node}": "node" must be a major version number`);
    if (seen.has(line.node)) fail(`line ${line.node} is listed twice`);
    seen.add(line.node);
    if (!STATUSES.has(line.status)) fail(`line ${line.node}: "status" must be one of ${[...STATUSES].join(', ')}`);
    if (!isDate(line.eol)) fail(`line ${line.node}: "eol" must be a YYYY-MM-DD date`);
  }
  if (!data.releasePolicy?.appliesFrom || !data.releasePolicy?.summary) fail('"releasePolicy" needs "appliesFrom" and "summary"');
  return data;
}

const majors = (data) => data.lines.map((l) => Number(l.node)).sort((a, b) => a - b);

export function matrixOf(data) {
  const sorted = majors(data).map(String);
  return { node: sorted, newest: sorted[sorted.length - 1] };
}

/**
 * In how many parts each system runs the unit tests (node --test-shard deals the sorted files out in turn).
 * One part more is one job more for each Node line. Linux stays whole: its coverage floor needs every test.
 */
const PARTS = { 'ubuntu-latest': 1, 'windows-latest': 2, 'macos-latest': 1 };

export function legsOf(data) {
  return Object.entries(PARTS).flatMap(([os, parts]) => matrixOf(data).node.flatMap((node) => (
    Array.from({ length: parts }, (_, i) => ({ os, node, part: i + 1, parts })))));
}

export function floorOf(data) { return String(majors(data)[0]); }

/* -------------------------------------------------------- documented floor */

// Each pattern captures the floor as group 1. They are explicit on purpose: a heuristic that tried to
// find "any Node number" would also fire on "Node 24 is the newest line" and on changelog history.
const FLOOR_CLAIMS = [
  /Node\.js \*\*(\d+)\+\*\*/g,                                   // README: Node.js **22+**
  /Node\.js (?:≥|>=) (\d+)/g,                                    // AUTHORING.md: Node.js ≥ 22
  /\| Node\.js \| \*\*(\d+)(?:\+| or later| o successiva)\*\*/g, // compatibility tables
  /Use Node\.js (\d+) or later/g,                                // CONTRIBUTING.md
  /so use (\d+) or later/g,                                      // contributing page (EN)
  /quindi usa la (\d+) o successiva/g,                           // contributing page (IT)
  /If this prints anything below `v(\d+)`/g,                     // compatibility (EN)
  /Se stampa qualcosa sotto `v(\d+)`/g,                          // compatibility (IT)
  /Node (\d+) is the tested floor/g,                             // installation aside (EN)
  /Node (\d+) è il limite verificato/g,                          // installation aside (IT)
  /Node (\d+) is the oldest of them/g,                           // installation body (EN)
  /Node (\d+) è la più vecchia/g,                                // installation body (IT)
];

/** Files that must state the floor at least once; absence is "unmeasured", not a pass. */
export const FLOOR_FILES = [
  'README.md',
  'README.it.md',
  'AUTHORING.md',
  'site/src/content/docs/en/reference/compatibility.md',
  'site/src/content/docs/it/reference/compatibility.md',
];
const ALSO_SCANNED = [
  'CONTRIBUTING.md',
  'site/src/content/docs/en/project/contributing.md',
  'site/src/content/docs/it/project/contributing.md',
];

/** [{ line, value, text }] for each statement of the floor in a text. */
export function parseFloorClaims(text) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const re of FLOOR_CLAIMS) for (const m of line.matchAll(re)) out.push({ line: i + 1, value: m[1], text: m[0] });
  });
  return out;
}

/**
 * @param {{ root: string, today?: string }} input  `today` (YYYY-MM-DD) is injectable for tests.
 */
export function checkNodeFloor({ root, today = new Date().toISOString().slice(0, 10) }) {
  const errors = [];
  const unmeasured = [];
  let data;
  try { data = loadNodeLts(path.join(root, ...DATA_REL.split('/'))); } catch (e) {
    return { status: 'unmeasured', errors, unmeasured: [e.message], floor: null, claimsChecked: 0 };
  }
  const floor = floorOf(data);
  if (today > data.expires) {
    errors.push(`${DATA_REL}: expired on ${data.expires} (${data.expiresBecause ?? 'no reason recorded'}). Re-read https://github.com/nodejs/release and update "lines", "retrieved" and "expires"`);
  }
  let claimsChecked = 0;
  for (const rel of [...FLOOR_FILES, ...ALSO_SCANNED]) {
    const file = path.join(root, ...rel.split('/'));
    if (!fs.existsSync(file)) {
      if (FLOOR_FILES.includes(rel)) unmeasured.push(`${rel} is missing: the documented Node floor could not be measured`);
      continue;
    }
    const claims = parseFloorClaims(fs.readFileSync(file, 'utf8'));
    if (claims.length === 0 && FLOOR_FILES.includes(rel)) unmeasured.push(`${rel}: no statement of the Node floor was found`);
    for (const c of claims) {
      claimsChecked += 1;
      if (c.value !== floor) errors.push(`${rel}:${c.line}: "${c.text}" says Node ${c.value}, the oldest supported line in ${DATA_REL} is ${floor}`);
    }
  }
  const status = errors.length ? 'drift' : unmeasured.length ? 'unmeasured' : 'clean';
  return { status, errors, unmeasured, floor, claimsChecked };
}
