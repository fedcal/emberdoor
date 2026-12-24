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
 * WHAT THIS CANNOT PROVE. Somebody who can write the chain can rewrite a record and then the whole
 * chain, or cut its last links; both verify. Only a copy of a link kept somewhere that person
 * cannot write (an anchor) shows it. And a record altered before it was sealed was never seen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { paths } from './emberdoor.mjs';
import { stateFiles } from './state-folders.mjs';
import { confined, mkdirConfined } from './install-record.mjs';

const DOMAIN = 'record-chain.1';
export const GENESIS = '0'.repeat(64);
export const MAX_BYTES = 64 * 1024 * 1024;
export const LIMIT = 'This cannot show that a record was true when it was sealed, nor anything about rows not yet sealed. '
  + 'Somebody who can write the chain can rewrite a record and the whole chain, or cut its last links, and this check passes: '
  + 'only an anchor kept where that person cannot write shows it.';

const posix = (p) => p.split(path.sep).join('/');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const lf = (buffer) => Buffer.from(buffer.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
const linkHash = (l) => sha(`${DOMAIN}\n${JSON.stringify([l.v, l.seq, l.at, l.prev, l.path, l.kind, l.row, l.digest])}`);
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

/**
 * Read one file inside the project. `state`: ok, absent, not-a-file (a link or a directory stands
 * where the record was, or the path leaves the project) or unreadable.
 */
export function readRecord(root, rel) {
  const full = path.resolve(root, rel);
  if (path.isAbsolute(rel) || !confined(root, full).ok) return { state: 'not-a-file', why: 'it is a link, goes through one, or is outside the project' };
  try {
    const stat = fs.lstatSync(full);
    if (!stat.isFile()) return { state: 'not-a-file', why: 'it is not a regular file' };
    if (stat.size > MAX_BYTES) return { state: 'unreadable', why: `it is larger than ${MAX_BYTES} bytes` };
    return { state: 'ok', buffer: fs.readFileSync(full) };
  } catch (err) {
    if (err.code === 'ENOENT') return { state: 'absent' };
    return { state: 'unreadable', why: err.code || err.message };
  }
}

/** The records looked at without being named: the ones Emberdoor itself writes, in every state folder. */
export function defaultSources(root) {
  const rel = (file) => posix(path.relative(root, file));
  const found = [['audit', 'actions.jsonl'], ['decisions.jsonl'], ['approvals.json']].flatMap((parts) => stateFiles(root, ...parts).map(rel));
  const list = (dir) => {
    try { return fs.readdirSync(dir, { withFileTypes: true }); } catch (err) { if (err.code === 'ENOENT') return []; throw err; }
  };
  for (const receipts of stateFiles(root, 'scratch', 'receipts')) {
    for (const session of list(receipts).filter((e) => e.isDirectory())) {
      for (const e of list(path.join(receipts, session.name))) {
        if (e.isFile() && e.name.endsWith('.json')) found.push(rel(path.join(receipts, session.name, e.name)));
      }
    }
  }
  return found.filter((file) => fs.existsSync(path.join(root, file))).sort();
}

const shapeProblem = (l, seq, prev) => {
  if (l === null || typeof l !== 'object' || l.v !== 1 || !['row', 'file', 'gone'].includes(l.kind)
    || typeof l.path !== 'string' || !l.path || typeof l.hash !== 'string') return 'it is not a link of this format';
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
 * `uncovered` lists what no link covers; `unreadable` what could not be looked at.
 */
export function verify(root, { include = [] } = {}) {
  const chain = readRecord(root, chainRel(root));
  const result = { exists: chain.state !== 'absent', links: [], breaks: [], uncovered: [], unreadable: [], covered: { rows: 0, files: 0 } };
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
    if (record.state === 'absent' && !links.length) { result.unreadable.push({ path: rel, why: 'there is no such file' }); continue; }
    if (isRows(rel)) checkRows(rel, links, record, result);
    else checkFile(rel, links, record, result);
  }
  result.breaks.sort((a, b) => a.seq - b.seq);
  return result;
}

function checkRows(rel, links, record, result) {
  const sealed = links.filter((l) => l.kind === 'row');
  if (record.state === 'not-a-file') {
    const into = sealed.length ? result.breaks : result.unreadable;
    into.push({ seq: sealed[0]?.seq, path: rel, why: record.why });
    return;
  }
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
    else if (record.state === 'not-a-file' && !last) result.unreadable.push({ path: rel, why: record.why });
    return;
  }
  if (last.kind === 'gone') return;
  const changed = (why) => result.breaks.push({ seq: last.seq, path: rel, why, file: record.state !== 'not-a-file', gone: record.state === 'absent' });
  if (record.state === 'absent') changed(`the file sealed on ${last.at} is gone`);
  else if (record.state === 'not-a-file') changed(record.why);
  else if (sha(lf(record.buffer)) !== last.digest) changed(`the file changed since it was sealed on ${last.at}`);
  else result.covered.files += 1;
}

/** The links a seal would add to a verified chain. */
function newLinks(root, state, { include, acceptChanged, at }) {
  const add = [];
  let prev = state.links.at(-1)?.hash ?? GENESIS;
  const push = (rel, kind, row, digest) => {
    const link = { v: 1, seq: state.links.length + add.length + 1, at, prev, path: rel, kind, row, digest };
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
  const before = verify(root, { include });
  if (!before.exists && !before.uncovered.length && !before.unreadable.length) return { status: 'sealed', added: [], state: before };
  mkdirConfined(root, path.dirname(file));
  const lock = `${file}.lock`;
  try { fs.writeFileSync(lock, '', { flag: 'wx' }); } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    return { status: 'busy', added: [], state: { lock: posix(path.relative(root, lock)) } };
  }
  try {
    const state = verify(root, { include });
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

/** Is the chain as committed at `rev` still the start of the chain here? Git is read only when asked. */
export function checkCommittedAnchor(root, rev) {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_./~^@{}-]*$/.test(String(rev))) return { status: 'unreadable', why: 'that is not a commit, tag or branch name' };
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  let then;
  try {
    then = execFileSync('git', ['--no-replace-objects', 'show', `${rev}:./${chainRel(root)}`],
      { cwd: root, env, maxBuffer: MAX_BYTES, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return { status: 'unreadable', why: `git cannot read ${chainRel(root)} at ${rev}` };
  }
  const old = parseChain(then);
  if (old.broken || !old.links.length) return { status: 'unreadable', why: `the chain committed at ${rev} is empty or does not verify` };
  const now = readRecord(root, chainRel(root));
  const links = now.state === 'ok' ? parseChain(now.buffer).links : [];
  return checkAnchor(links, anchorOf(old.links));
}
