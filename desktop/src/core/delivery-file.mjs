/**
 * What a project says about its own delivery, in `delivery.json` of the folder that keeps its state (tenant.v1 and
 * environment.v1 of the plugins). This is the only place that knows the format. The file states things; it does not prove them.
 *
 *   { state: 'absent' | 'gone' | 'unreadable' | 'newer' | 'found', tenant, platform, environments, pages }
 *
 * Who reads it from the disk adds `folder`, the name of that folder, and `other` (computer/state-folder.mjs).
 *
 * An environment is { id, name, remoteName, role, approval, url, opens, unusual }: `approval` is null when the file names
 * none, `opens` is true when its address may be opened, and `unusual` when the name of the site has letters that can look
 * like others. `url` is then in the form that programs use, `xn--`. `remoteName` is what its platform calls it: the
 * file can say it, else it is the id, and it is null when what the file says is not a name. `pages` are those of the project on its platform, and `repository` its name there, or null.
 */
import { PRODUCT } from './identity.mjs';
import { plain } from './plain.mjs';

export const DELIVERY_NAME = 'delivery.json';
/** Where it is in a project that has no folder yet. */
export const DELIVERY_FILE = `${PRODUCT.folder}/${DELIVERY_NAME}`;
const NEW_PLACE = Object.freeze({ folder: PRODUCT.folder, other: null });
/** The values the app has a word for. Any other one is shown as it is. */
export const ROLES = Object.freeze(['development', 'acceptance', 'production', 'other']);
export const APPROVALS = Object.freeze(['platform', 'manual', 'ticket']);
const FORMAT = 'tenant.v1';
const MAX_ENVIRONMENTS = 50;
const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
/** Of an environment on its platform, as environment.v1 has it. */
const LONGEST_NAME = 255;
/** `owner/name`: neither begins with a dot, so no part of an address can be `..`. */
export const REPOSITORY = /^[A-Za-z0-9_-][\w.-]{0,99}\/[A-Za-z0-9_-][\w.-]{0,99}$/;
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
/** Pages of a project on a platform, by the name that the file gives to the platform. */
const PLATFORM_PAGES = {
  github: { name: 'GitHub', site: 'https://github.com', pages: { runs: '/actions', deployments: '/deployments' } },
};

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const nothing = (state) => ({ state, tenant: '', platform: null, repository: null, environments: [], pages: [] });

/** An https page, or one on this computer; no user, no query, and nothing in it that is not seen. */
function mayOpen(address) {
  if (typeof address !== 'string' || !URL.canParse(address) || plain(address) !== address) return false;
  const { protocol, hostname, username, password, search, hash } = new URL(address);
  if (username || password || search || hash) return false;
  return protocol === 'https:' || (protocol === 'http:' && LOCAL.has(hostname));
}

/** The address that really opens: a program may read another site in what is written, or letters may look like others. */
function trueAddress(address) {
  if (typeof address !== 'string' || !URL.canParse(address)) return { url: textOr(address, ''), unusual: false };
  const { host, hostname, href } = new URL(address);
  const same = host === '' || href === address || href === `${address}/`;
  return { url: same ? address : href, unusual: hostname.split('.').some((part) => part.startsWith('xn--')) };
}

const textOr = (value, other) => (typeof value === 'string' && value !== '' ? value : other);

const orderOf = ({ order }) => (Number.isInteger(order) ? order : 0);

function readEnvironment({ id, label, role, approval, url, forgeEnvironment }) {
  const remoteName = forgeEnvironment === undefined ? id : textOr(forgeEnvironment, null);
  return { id, name: textOr(label, id), remoteName: remoteName !== null && remoteName.length <= LONGEST_NAME ? remoteName : null, role: textOr(role, 'other'), approval: textOr(approval, null), ...trueAddress(url), opens: mayOpen(url) };
}

function pagesOf(forge) {
  const platform = isRecord(forge) && Object.hasOwn(PLATFORM_PAGES, forge.provider) ? PLATFORM_PAGES[forge.provider] : null;
  if (!platform) return { platform: null, repository: null, pages: [] };
  const { site = platform.site, repository } = forge;
  if (![platform.site, `${platform.site}/`].includes(site) || typeof repository !== 'string' || !REPOSITORY.test(repository)) return { platform: platform.name, repository: null, pages: [] };
  return { platform: platform.name, repository, pages: Object.entries(platform.pages).map(([id, page]) => ({ id, url: `${platform.site}/${repository}${page}` })) };
}

/** When the folder of the project itself is not there: this says nothing about its file. */
export const GONE = Object.freeze({ ...nothing('gone'), ...NEW_PLACE });
/** What is known of a file that could not be read. */
export const UNREAD = Object.freeze({ ...nothing('unreadable'), ...NEW_PLACE });

/** `text` is null when there is no file. A file that is wrong in part is not shown in part. */
export function readDelivery(text) {
  if (text === null) return nothing('absent');
  let file;
  try { file = JSON.parse(text); } catch { return nothing('unreadable'); }
  if (!isRecord(file)) return nothing('unreadable');
  if (file.schema !== FORMAT) return nothing(/^tenant\.v\d+$/.test(file.schema) ? 'newer' : 'unreadable');
  const { environments, tenant } = file;
  const good = Array.isArray(environments) && environments.length <= MAX_ENVIRONMENTS && environments.every((e) => isRecord(e) && typeof e.id === 'string' && ID.test(e.id));
  if (!good || new Set(environments.map(({ id }) => id)).size < environments.length) return nothing('unreadable');
  const inOrder = environments.toSorted((a, b) => orderOf(a) - orderOf(b));
  return { state: 'found', tenant: textOr(tenant, ''), ...pagesOf(file.forge), environments: inOrder.map(readEnvironment) };
}

/** The address behind an id that the window gives: `environment.<id>` or the id of a page. Null when it may not be opened. */
export function addressIn({ environments, pages }, id) {
  const environment = environments.find((e) => `environment.${e.id}` === id);
  if (environment) return environment.opens ? environment.url : null;
  return pages.find((page) => page.id === id)?.url ?? null;
}
