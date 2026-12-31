/**
 * The contracts of the last release, as its tag holds them. Node standard library and git only.
 *
 * A hash that is kept in the repository can be edited in the same commit as the contract, and then the two agree. The tag of a release
 * cannot: people have what it holds, so it is what a contract is compared with.
 *
 *   releasedContracts({ root })  { tag, contracts: Map(id -> text) } or { reason } when no tag can be read. Line ends are LF.
 *
 * The tag is the one with the highest version among those in the history of HEAD. A shallow clone, a copy without git or a folder inside
 * another repository has none that can be trusted.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const TAGS = 'emberdoor-core--v*';
const SCHEMAS = 'plugins/emberdoor-core/schemas/';
const SUFFIX = '.schema.json';
const MAX_BYTES = 64 * 1024 * 1024;

export function releasedContracts({ root }) {
  const git = (...args) => {
    const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BYTES, stdio: ['ignore', 'pipe', 'ignore'] });
    return r.status === 0 ? r.stdout : null;
  };
  const top = git('rev-parse', '--show-toplevel')?.trim();
  if (!top || fs.realpathSync(top) !== fs.realpathSync(root)) return { reason: 'this folder is not a git repository' };
  const tag = git('tag', '--list', TAGS, '--merged', 'HEAD', '--sort=-v:refname')?.split('\n')[0].trim();
  if (!tag) return { reason: `no tag ${TAGS} in the history of this clone: fetch the tags and the whole history` };
  const files = git('ls-tree', '--name-only', tag, SCHEMAS)?.split('\n').map((f) => f.trim()).filter((f) => f.endsWith(SUFFIX)) ?? [];
  const read = files.map((f) => [f.slice(SCHEMAS.length, -SUFFIX.length), git('show', `${tag}:${f}`)]);
  if (!read.length || read.some(([, text]) => text === null)) return { reason: `the contracts of ${tag} could not be read` };
  return { tag, contracts: new Map(read.map(([id, text]) => [id, text.replaceAll('\r\n', '\n')])) };
}
