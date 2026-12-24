/**
 * A hash chain over a project's records (ROADMAP M99, first slice). Node standard library only.
 *
 * The chain is a file of its own beside the records, `audit/chain.jsonl` in the state folder. Nothing that
 * writes a record changes: a record is covered from the moment somebody seals it, and a record with
 * no link is "not covered", which is not a fault. Two kinds of link:
 *
 *   row    one terminated line of a .jsonl file that only grows (actions, decisions)
 *   file   the whole content of a file that is rewritten in place (approvals, receipts); `gone`
 *          says that a person accepted its removal
 *
 * Each link carries the digest of the record, the hash of the link before it and its own hash, so
 * a link that is edited, removed or moved is found where it happens. Line ends are read as LF (a
 * checkout with core.autocrlf rewrites them, and the chain is meant to be kept in git).
 *
 * ONE RULE for what stands where a record should be. Only nothing at all is passed over in silence.
 * A link or a folder there is a break where a link names that path, and "not read" where none does. A
 * file that may not be read is "not read" either way, and so is a chain in a second state folder.
 *
 * BY DEFAULT ONLY WHAT GIT TRACKS IS SEALED, so that a copy of the project does not fail over files
 * that never left one computer. A file git does not track is sealed when it is named, or when the
 * chain already holds it. Each link says, inside its hash, whether git tracked the file when it was
 * sealed (`held`), and a missing file is judged by that alone: never tracked is "not on this
 * computer", anything else (a link with no note included) is removed. What git says today decides
 * nothing: whoever deletes a record can untrack and ignore it first. Only `seal` asks git.
 *
 * WHAT THIS CANNOT PROVE. Somebody who can write the chain can rewrite a record and then the whole
 * chain, or cut its last links; both verify. Only a copy of a link kept somewhere that person
 * cannot write (an anchor) shows it, and only up to the link it names. And a record altered before it was
 * sealed was never seen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { paths } from './emberdoor.mjs';
import { STATE_DIRS } from './names.mjs';
import { runGit } from './safe-git.mjs';
import { confined, mkdirConfined } from './install-record.mjs';

const DOMAIN = 'record-chain.1';
export const GENESIS = '0'.repeat(64);
export const MAX_BYTES = 64 * 1024 * 1024;
export const LIMIT = 'This cannot show that a record was true when it was sealed, nor anything about rows not yet sealed. '
  + 'Somebody who can write the chain can rewrite a record and the whole chain, or cut its last links, and this check passes: '
  + 'only an anchor kept where that person cannot write shows it, and only up to the link it names: later links can still be cut or rewritten.';
const SECOND_CHAIN = 'a second chain, in another state folder: it is not checked, and nothing is sealed while it is there';

const posix = (p) => p.split(path.sep).join('/');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const lf = (buffer) => Buffer.from(buffer.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
// A link with no `held` hashes as it did before the field existed.
const linkHash = (l) => sha(`${DOMAIN}\n${JSON.stringify([l.v, l.seq, l.at, l.prev, l.path, l.kind, l.row, l.digest, ...(l.held === undefined ? [] : [l.held])])}`);
const HELD = [undefined, 'tracked', 'local'];
/** Was git not tracking this file at every seal since its last accepted removal? */
const sealedLocal = (links) => links.slice(links.findLastIndex((l) => l.kind === 'gone') + 1).every((l) => l.held === 'local');
const isRows = (rel) => rel.endsWith('.jsonl');

export const chainFile = (root) => path.join(paths(root).base, 'audit', 'chain.jsonl');
export const chainRel = (root) => posix(path.relative(root, chainFile(root)));

/** The terminated lines of a text, CR stripped, as buffers; `partial` when bytes follow the last LF. */
function lines(buffer) {
  const rows = [];
  let start = 0;
  for (let end = buffer.indexOf(10); end !== -1; end = buffer.indexOf(10, start)) {
    rows.push(buffer.subarray(start, buffer[end - 1] === 13 && end > start ? end - 1 : end));
    start = end + 1;
  }
  return { rows, partial: start < buffer.length ? buffer.subarray(start) : null };
}

/** What stands at `rel`, without reading it: absent, there, not-a-file (a link on the way) or unreadable. */
function standsAt(root, rel) {
  const full = path.resolve(root, rel);
  let stat = null;
  try { stat = fs.lstatSync(full); } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') return { state: 'unreadable', why: err.code || err.message };
  }
  if (path.isAbsolute(rel) || !confined(root, full).ok) return { state: 'not-a-file', why: 'it is a link, goes through one, or is outside the project' };
  return stat ? { state: 'there', stat, full } : { state: 'absent' };
}

/**
 * Read one file inside the project. `state`: ok, absent, not-a-file (a link or a directory stands
 * where the record was, or the path leaves the project) or unreadable.
 */
export function readRecord(root, rel) {
  const at = standsAt(root, rel);
  if (at.state !== 'there') return at;
  try {
    if (!at.stat.isFile()) {
      if (at.stat.isDirectory()) fs.readdirSync(at.full); // a folder nobody may list is "unreadable"
      return { state: 'not-a-file', why: 'it is not a regular file' };
    }
    if (at.stat.size > MAX_BYTES) return { state: 'unreadable', why: `it is larger than ${MAX_BYTES} bytes` };
    return { state: 'ok', buffer: fs.readFileSync(at.full) };
  } catch (err) {
    return { state: 'unreadable', why: err.code || err.message };
  }
}

/**
 * The records looked at without being named: the ones Emberdoor itself writes, in every state folder.
 * A folder of receipts that cannot be walked is returned as a path itself, to be reported.
 */
export function defaultSources(root) {
  const found = [];
  const list = (rel) => {
    const at = standsAt(root, rel);
    if (at.state === 'absent') return [];
    if (at.state === 'there' && at.stat.isDirectory()) {
      try { return fs.readdirSync(at.full, { withFileTypes: true }); } catch { /* reported below */ }
    }
    found.push(rel);
    return [];
  };
  for (const dir of STATE_DIRS) {
    for (const name of ['audit/actions.jsonl', 'decisions.jsonl', 'approvals.json']) {
      if (standsAt(root, `${dir}/${name}`).state !== 'absent') found.push(`${dir}/${name}`);
    }
    const receipts = `${dir}/scratch/receipts`;
    for (const session of list(receipts)) {
      const rel = `${receipts}/${session.name}`;
      if (session.isSymbolicLink()) found.push(rel);
      else if (session.isDirectory()) {
        for (const e of list(rel)) if (e.name.endsWith('.json')) found.push(`${rel}/${e.name}`);
      }
    }
  }
  return found.sort();
}

/** Is this file in git's index? null when git cannot say. */
function tracked(root, rel) {
  try { return runGit(root, ['--literal-pathspecs', 'ls-files', '-z', '--', rel]) !== ''; } catch { return null; }
}

/** Does git ignore this path? Only says why a seal left a file out. null when git cannot say. */
function ignored(root, rel) {
  try {
    runGit(root, ['check-ignore', '-q', '--', `./${rel}`]);
    return true;
  } catch (err) {
    return err.status === 1 ? false : null;
  }
}

/** Where a sealed path names a state folder that is not there: which one, and how to put it right. */
function renamedFolder(root, rel) {
  const [dir] = rel.split('/');
  const here = path.basename(paths(root).base);
  if (!STATE_DIRS.includes(dir) || dir === here || standsAt(root, dir).state !== 'absent') return '';
  return `; the chain expects the folder ${dir}/, which is not there: if ${here}/ is that folder renamed, rename ${here}/ back to ${dir}/`;
}

const shapeProblem = (l, seq, prev) => {
  if (l === null || typeof l !== 'object' || l.v !== 1 || !['row', 'file', 'gone'].includes(l.kind)
    || typeof l.path !== 'string' || !l.path || typeof l.hash !== 'string' || !HELD.includes(l.held)) return 'it is not a link of this format';
  if (l.seq !== seq) return `its number is ${JSON.stringify(l.seq)} where ${seq} is expected: links were removed, added or moved`;
  if (l.prev !== prev) return 'it does not follow the link before it: links were removed, replaced or moved';
  if (linkHash(l) !== l.hash) return 'its own hash does not match its content: the link was edited';
  return null;
};

/** The links of a chain text, up to the first one that does not hold. */
export function parseChain(buffer) {
  const { rows, partial } = lines(buffer);
  const links = [];
  const sealedRows = new Map();
  let prev = GENESIS;
  for (const [i, raw] of [...rows, ...(partial ? [partial] : [])].entries()) {
    const seq = i + 1;
    let link = null;
    try { link = JSON.parse(raw.toString('utf8')); } catch { /* reported below */ }
    let why = i === rows.length ? 'the line is not terminated: the chain was cut or an interrupted seal left half a link' : shapeProblem(link, seq, prev);
    if (!why && link.kind === 'row') {
      const next = (sealedRows.get(link.path) ?? 0) + 1;
      if (link.row !== next) why = `it seals row ${link.row} of ${link.path} where row ${next} is expected`;
      else sealedRows.set(link.path, next);
    }
    if (why) return { links, broken: { seq, why } };
    links.push(link);
    prev = link.hash;
  }
  return { links, broken: null };
}

/**
 * Compare the records with the chain. `breaks` are in chain order, the first is where it breaks.
 * `uncovered` lists what no link covers; `unreadable` what could not be looked at; `away` the sealed
 * files that are not on this computer. Neither of the last two was checked.
 */
export function verify(root, { include = [] } = {}) {
  const chain = readRecord(root, chainRel(root));
  const result = { exists: chain.state !== 'absent', links: [], breaks: [], uncovered: [], unreadable: [], away: [], covered: { rows: 0, files: 0 } };
  for (const dir of STATE_DIRS) {
    const rel = `${dir}/audit/chain.jsonl`;
    if (rel === chainRel(root)) continue;
    const at = standsAt(root, rel);
    if (at.state !== 'absent') result.unreadable.push({ path: rel, why: at.state === 'there' ? SECOND_CHAIN : at.why });
  }
  if (chain.state !== 'ok' && chain.state !== 'absent') {
    result.unreadable.push({ path: chainRel(root), why: chain.why });
    return result;
  }
  const parsed = chain.state === 'ok' ? parseChain(chain.buffer) : { links: [], broken: null };
  result.links = parsed.links;
  if (parsed.broken) result.breaks.push({ seq: parsed.broken.seq, path: chainRel(root), line: parsed.broken.seq, why: parsed.broken.why });

  const byPath = new Map();
  for (const link of parsed.links) byPath.set(link.path, [...(byPath.get(link.path) ?? []), link]);
  for (const rel of new Set([...byPath.keys(), ...defaultSources(root), ...include])) {
    const links = byPath.get(rel) ?? [];
    const record = readRecord(root, rel);
    if (record.state === 'unreadable') { result.unreadable.push({ path: rel, why: record.why }); continue; }
    if (record.state === 'not-a-file') {
      // Something else stands where the record should be: sealed, it was removed; never sealed, it was not read.
      if (links.length) result.breaks.push({ seq: (isRows(rel) ? links[0] : links.at(-1)).seq, path: rel, why: record.why });
      else result.unreadable.push({ path: rel, why: record.why });
      continue;
    }
    if (record.state === 'absent' && !links.length) { result.unreadable.push({ path: rel, why: 'there is no such file' }); continue; }
    if (record.state === 'absent' && links.at(-1).kind !== 'gone' && sealedLocal(links)) {
      result.away.push({ path: rel, why: `not on this computer: git did not track it when it was sealed, so it was not checked${renamedFolder(root, rel)}` });
      continue;
    }
    if (isRows(rel)) checkRows(rel, links, record, result);
    else checkFile(rel, links, record, result);
  }
  const breaks = result.breaks.map((b) => ({ ...b, why: `${b.why}${renamedFolder(root, b.path)}` })).sort((a, b) => a.seq - b.seq);
  return { ...result, breaks };
}

function checkRows(rel, links, record, result) {
  const sealed = links.filter((l) => l.kind === 'row');
  const { rows, partial } = record.state === 'ok' ? lines(record.buffer) : { rows: [], partial: null };
  const all = partial ? [...rows, partial] : rows;
  for (const [i, link] of sealed.entries()) {
    if (i >= all.length) {
      result.breaks.push({ seq: link.seq, path: rel, line: i + 1, why: `row ${i + 1} and every sealed row after it are gone` });
      return;
    }
    if (sha(all[i]) !== link.digest) {
      result.breaks.push({ seq: link.seq, path: rel, line: i + 1, why: 'the row is not the one that was sealed: altered, or a row was inserted or removed here' });
      return;
    }
    result.covered.rows += 1;
  }
  if (all.length > sealed.length) result.uncovered.push({ path: rel, from: sealed.length + 1, to: all.length, unterminated: Boolean(partial) });
}

function checkFile(rel, links, record, result) {
  const last = links.filter((l) => l.kind !== 'row').at(-1);
  if (!last || (last.kind === 'gone' && record.state === 'ok')) {
    if (record.state === 'ok') result.uncovered.push({ path: rel });
    return;
  }
  if (last.kind === 'gone') return;
  const changed = (why) => result.breaks.push({ seq: last.seq, path: rel, why, file: true, gone: record.state === 'absent' });
  if (record.state === 'absent') changed(`the file sealed on ${last.at} is gone`);
  else if (sha(lf(record.buffer)) !== last.digest) changed(`the file changed since it was sealed on ${last.at}`);
  else result.covered.files += 1;
}

/** What a seal takes of the uncovered records: the named, those the chain already holds, those git tracks. */
function choose(root, state, include) {
  const known = new Set([...include, ...state.links.map((l) => l.path)]);
  const asked = state.uncovered.map((u) => ({ u, is: known.has(u.path) || tracked(root, u.path) }));
  const unanswered = asked.filter((a) => a.is === null)
    .map((a) => ({ path: a.u.path, why: 'git cannot say whether it is tracked, so it is not sealed: name it with --include' }));
  return {
    ...state,
    uncovered: asked.filter((a) => a.is === true).map((a) => a.u),
    unreadable: [...state.unreadable, ...unanswered],
    leftOut: asked.filter((a) => a.is === false).map((a) => ({ path: a.u.path, ignored: ignored(root, a.u.path) === true })),
  };
}

/** The links a seal would add to a verified chain. */
function newLinks(root, state, { include, acceptChanged, at }) {
  const add = [];
  let prev = state.links.at(-1)?.hash ?? GENESIS;
  const notes = new Map();
  // What git says of the file now, written down once. No answer, no note: it counts as tracked.
  const note = (rel) => {
    if (!notes.has(rel)) {
      const is = tracked(root, rel);
      notes.set(rel, is === null ? {} : { held: is ? 'tracked' : 'local' });
    }
    return notes.get(rel);
  };
  const push = (rel, kind, row, digest) => {
    const link = { v: 1, seq: state.links.length + add.length + 1, at, prev, path: rel, kind, row, digest, ...(kind === 'gone' ? {} : note(rel)) };
    const full = { ...link, hash: linkHash(link) };
    add.push(full);
    prev = full.hash;
  };
  for (const u of state.uncovered) {
    const { buffer } = readRecord(root, u.path);
    if (isRows(u.path)) {
      // Only terminated rows: a row still being written is sealed next time.
      lines(buffer).rows.slice(u.from - 1).forEach((row, i) => push(u.path, 'row', u.from + i, sha(row)));
    } else push(u.path, 'file', null, sha(lf(buffer)));
  }
  if (acceptChanged) {
    for (const b of state.breaks.filter((x) => x.file)) {
      if (b.gone) push(b.path, 'gone', null, null);
      else {
        const record = readRecord(root, b.path);
        if (record.state === 'ok') push(b.path, 'file', null, sha(lf(record.buffer)));
      }
    }
  }
  return add;
}

/**
 * Extend the chain over what is not covered yet. Never seals over a break: a broken link or an
 * altered row refuses everything, and a rewritten file refuses unless `acceptChanged`.
 * @returns {{ status: 'sealed'|'broken'|'unreadable'|'busy', added: object[], state: object }}
 */
export function seal(root, { include = [], acceptChanged = false, at = new Date().toISOString() } = {}) {
  const file = chainFile(root);
  if (!confined(root, file).ok) return { status: 'unreadable', added: [], state: { unreadable: [{ path: chainRel(root), why: 'the chain path is a link or leaves the project' }], breaks: [] } };
  // A project with nothing to seal is left as it was.
  const before = choose(root, verify(root, { include }), include);
  if (before.unreadable.length) return { status: 'unreadable', added: [], state: before };
  if (!before.exists && !before.uncovered.length) return { status: 'sealed', added: [], state: before };
  mkdirConfined(root, path.dirname(file));
  const lock = `${file}.lock`;
  try { fs.writeFileSync(lock, '', { flag: 'wx' }); } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    return { status: 'busy', added: [], state: { lock: posix(path.relative(root, lock)) } };
  }
  try {
    const state = choose(root, verify(root, { include }), include);
    if (state.unreadable.length) return { status: 'unreadable', added: [], state };
    if (state.breaks.some((b) => !b.file) || (state.breaks.length && !acceptChanged)) return { status: 'broken', added: [], state };
    const added = newLinks(root, state, { include, acceptChanged, at });
    if (added.length) fs.appendFileSync(file, added.map((l) => `${JSON.stringify(l)}\n`).join(''));
    return { status: 'sealed', added, state };
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/** `<number>:<hash>` of the last link, the short form of an anchor. */
export const anchorOf = (links) => (links.length ? `${links.at(-1).seq}:${links.at(-1).hash}` : null);

/** Is the link an anchor names still where it was? `status`: ok, mismatch or unreadable. */
export function checkAnchor(links, text) {
  const m = /^([1-9]\d*):([0-9a-f]{64})$/.exec(String(text));
  if (!m) return { status: 'unreadable', why: 'an anchor is <link number>:<64 hex characters>, as `records anchor` prints it' };
  const [, seq, hash] = m;
  if (links[Number(seq) - 1]?.hash === hash) return { status: 'ok', seq: Number(seq) };
  return { status: 'mismatch', why: `link ${seq} of the chain is not the anchored one: the chain was rewritten or cut` };
}

/** Is the chain as committed at `rev` still the start of the chain here? Read from git only when a rev is given. */
export function checkCommittedAnchor(root, rev) {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_./~^@{}-]*$/.test(String(rev))) return { status: 'unreadable', why: 'that is not a commit, tag or branch name' };
  let then;
  try {
    then = Buffer.from(runGit(root, ['--no-replace-objects', 'show', `${rev}:./${chainRel(root)}`], { maxBuffer: MAX_BYTES }), 'utf8');
  } catch {
    return { status: 'unreadable', why: `git cannot read ${chainRel(root)} at ${rev}` };
  }
  const old = parseChain(then);
  if (old.broken || !old.links.length) return { status: 'unreadable', why: `the chain committed at ${rev} is empty or does not verify` };
  const now = readRecord(root, chainRel(root));
  const links = now.state === 'ok' ? parseChain(now.buffer).links : [];
  return checkAnchor(links, anchorOf(old.links));
}
