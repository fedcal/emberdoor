/**
 * `emberdoor delivery one-build <folder or file>`: is the address of an environment inside what was built? (REQ-DELIV-039)
 *
 * One build serves every environment. A frontend built with the address of acceptance inside would call acceptance from
 * production, so it cannot be promoted. The pipeline runs this on the output of the build, before it is packed, and
 * the result counts as a test of the kind `one-build`: the promotion asks for it (lib/promotion.mjs).
 *
 * It looks for the host of every `url` of the delivery file, as bytes, also inside compressed files. It cannot see an
 * address that is put together from pieces when the program runs, and it says nothing about one in another place.
 *
 * Exit: 0 every file was read and no address is inside; 1 one is; 2 a file could not be read, or there is nothing to read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readTenant } from './tenant.mjs';
import { clean } from './text.mjs';
import { contentsOf } from './unpack.mjs';

const MAX_FILES = 100_000;
const MAX_BYTES = 512 * 1024 * 1024;
const REPORT = { command: 'one-build', format: 1, verdict: 'could-not-measure', exitCode: 2, files: 0, found: [], notRead: [], reason: null };

/** Each environment that has an address, and how the address is written in a file. */
const hostsOf = (tenant) => tenant.environments.filter((e) => e.url).map((e) => ({ environment: e.id, host: new URL(e.url).host.toLowerCase() }));

/** Every ordinary file under a folder. A link is a problem and not a file: nobody can say what will be packed. */
function filesUnder(at) {
  const files = [];
  const links = [];
  const waiting = [at];
  while (waiting.length && files.length <= MAX_FILES) {
    const here = waiting.pop();
    const s = fs.lstatSync(here);
    if (s.isDirectory()) waiting.push(...fs.readdirSync(here).map((n) => path.join(here, n)));
    else if (s.isFile() && s.size <= MAX_BYTES) files.push(here);
    else links.push(here);
  }
  return { files: files.sort(), links };
}

/**
 * Whether a text has this host. `orders.example.com` is also the end of `test.orders.example.com`: a place where a longer
 * host of the delivery file ends is that one. Any other place counts, because a doubt here has to stop the build.
 */
function holdsHost(text, host, hosts) {
  const longer = hosts.map((h) => h.host).filter((h) => h.length > host.length && h.includes(host));
  for (let at = text.indexOf(host); at >= 0; at = text.indexOf(host, at + 1)) {
    const covered = longer.some((l) => { const from = at - l.indexOf(host); return from >= 0 && text.startsWith(l, from); });
    if (!covered) return true;
  }
  return false;
}

export function addressesIn(file, hosts) {
  const contents = contentsOf(path.basename(file), fs.readFileSync(file));
  if (!contents) return null;
  // One byte for one character, so that a text of any kind keeps its length and nothing is lost.
  const texts = contents.map((b) => b.toString('latin1').toLowerCase());
  return hosts.filter(({ host }) => texts.some((t) => holdsHost(t, host, hosts))).map((h) => h.environment);
}

export function oneBuild(ctx, { key }) {
  const read = readTenant(ctx.root, ctx.kernel);
  if (!read.tenant) return { ...REPORT, reason: `the delivery file cannot be used: ${read.problems[0].text}` };
  const at = path.resolve(ctx.root, key);
  const relative = path.relative(ctx.root, at);
  if (relative.startsWith('..') || path.isAbsolute(relative) || !fs.existsSync(at)) return { ...REPORT, reason: 'there is no such file or folder in the project' };
  const hosts = hostsOf(read.tenant);
  const { files, links } = filesUnder(at);
  const name = (f) => clean(path.relative(ctx.root, f).split(path.sep).join('/'), 500);
  const seen = files.map((f) => ({ file: name(f), environments: addressesIn(f, hosts) }));
  const found = seen.filter((s) => s.environments?.length);
  const notRead = [...links.map(name), ...seen.filter((s) => !s.environments).map((s) => s.file)];
  const more = { ...REPORT, files: files.length, found, notRead };
  if (found.length) return { ...more, verdict: 'found', exitCode: 1 };
  if (!hosts.length) return { ...more, reason: 'no environment of the delivery file has a url, so there is nothing to look for' };
  if (notRead.length || !files.length || files.length > MAX_FILES) return { ...more, reason: files.length ? 'not every file could be read' : 'there is no file' };
  return { ...more, verdict: 'none', exitCode: 0 };
}

const WORDS = { none: 'No address of an environment is in these files', found: 'An address is inside, so this build cannot serve every environment: read it when the program starts', 'could-not-measure': 'Could not measure' };
export const renderOneBuild = (r) => [
  ...r.found.map((f) => `  ${f.file}: the address of ${f.environments.map((e) => clean(e)).join(', ')}`),
  ...r.notRead.map((f) => `  not read: ${f}`),
  `${WORDS[r.verdict]}${r.reason ? `: ${clean(r.reason, 300)}` : ''}. ${r.files} files looked at (exit ${r.exitCode})`,
].join('\n');
