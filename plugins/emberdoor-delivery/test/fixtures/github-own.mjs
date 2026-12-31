/**
 * One run of the pipeline that Emberdoor prints, for the change of github-history.mjs, as the platform answers at any minute of it.
 * The shapes are the ones of GitHub's own description of its API (github.com/github/rest-api-description, api.github.com, read on
 * 2026-12-31): `workflow-run`, `job`, `artifact`, and 302 for the download of an archive. No answer was recorded on GitHub.
 *
 *   ownRun(d, { now, edit })    put it in the data: what ended by the minute `now` is there, the rest runs or is not there yet
 *   zipOf({ name: text })       an archive
 *   storage(d)                  the table of the server where the archives are kept: another host, which must see no credential
 */
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { at, digestsOf } from './history.mjs';
import { run as check, suite } from './github-history.mjs';

export const RUN = 950;
export const PIPELINE = '.github/workflows/emberdoor-delivery.yml';
const digests = digestsOf('two');
const targets = (list = digests) => list.map((c) => ({ id: c.component, status: 'pass', targets: [c.digest] }));
const results = (kind, ran, failed = 0) => JSON.stringify({ command: 'results', kind, evidence: { status: failed ? 'fail' : 'pass', ran, failed, passed: ran - failed, skipped: 0 } });
const observe = (verdict, list) => JSON.stringify({ command: 'observe', verdict, components: targets(list) });

/** name: [from, to, conclusion, files]. The last job writes the record: it is the one that asks, so it never ends here. */
const JOBS = () => ({
  build: [41, 46, 'success', {
    'emberdoor-results-unit.json': results('unit', 120), 'emberdoor-one-build-web.json': JSON.stringify({ command: 'one-build', verdict: 'none', files: 14 }),
    ...Object.fromEntries(digests.map((c) => [`emberdoor-build-${c.component}.json`, JSON.stringify({ command: 'build', components: [{ id: c.component, digest: c.digest }] })])),
  }],
  'end-to-end': [47, 50, 'success', { 'emberdoor-results-end-to-end.json': results('end-to-end', 8) }],
  'deploy-development': [51, 56, 'success', {
    'emberdoor-before.json': observe('observed', digestsOf('one')), 'emberdoor-after.json': observe('deployed'),
    'emberdoor-promotion.json': JSON.stringify({ command: 'promote', promotion: { components: digests.map((c) => ({ id: c.component, digest: c.digest })) } }),
  }],
  'functional-development': [57, 60, 'success', { 'emberdoor-results-functional.json': results('functional', 9) }],
  'look-development': [61, 63, 'success', { 'emberdoor-still.json': observe('deployed') }],
  record: [64, 66, 'success', null],
});

export function zipOf(files, { method = 8 } = {}) {
  const [parts, list] = [[], []];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const [raw, called] = [Buffer.from(text), Buffer.from(name)];
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt16LE(called.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(method, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(called.length, 28); entry.writeUInt32LE(offset, 42);
    parts.push(local, called, data);
    list.push(entry, called);
    offset += 30 + called.length + data.length;
  }
  const directory = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length / 2, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}
export const digestOf = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

export function ownRun(d, { now = 65, edit = () => {} } = {}) {
  const jobs = JOBS();
  edit(jobs);
  d.kept = {};
  d.artifacts = { [RUN]: [] };
  d.runs.two = d.runs.two.filter((r) => r.check_suite.id !== RUN);
  d.suites.two = [...d.suites.two.filter((s) => s.id !== RUN), suite(RUN, 41, { path: PIPELINE, ...(now >= 66 ? {} : { status: 'in_progress', conclusion: null }) })];
  Object.entries(jobs).forEach(([name, [from, to, conclusion, files]], i) => {
    if (from > now) return;
    d.runs.two.push(check(950 + i, name, conclusion, from, to <= now ? to : null, { check_suite: { id: RUN } }));
    if (to > now || !files) return;
    const [id, bytes] = [7000 + i, zipOf(files)];
    d.kept[id] = bytes;
    d.artifacts[RUN].push({ id, name, expired: false, digest: digestOf(bytes), size_in_bytes: bytes.length, created_at: at(to), workflow_run: { id: RUN } });
  });
}

export const storage = (d) => (key) => {
  const id = /^GET \/kept\/(\d+)\?sig=/.exec(key)?.[1];
  return id && d.kept[id] ? { status: 200, text: d.kept[id], headers: { 'content-type': 'application/zip' } } : { status: 403, json: {} };
};
