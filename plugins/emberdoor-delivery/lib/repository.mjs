/**
 * The one repository that holds a project's record and its delivery file, and whether an address is that one.
 * Pure functions. Node standard library only.
 *
 *   repositoryOf(forge, platforms) -> null | { key, name, accepts(address), ofItsHost(address) }
 *     forge     the part of the delivery file. Null comes back when it names no repository, or an unknown platform
 *     key       the same text for the same repository; `name` is for a person
 *     accepts   true for the https and ssh addresses of it that data/platforms.json gives, and for nothing else:
 *               not for a folder, `.`, `file:`, `ext:`, http, another host, or a path that only ends like it
 *
 *     ofItsHost true for an https address, without a user, on the host where the repository is read over https
 *
 * An address can hold a user and a password. It is compared here and never returned, printed or kept.
 */
/**
 * The whole of an address that can be accepted: what it may hold is listed, and everything else is refused. So there is
 * one way to read it, and the host that is compared is the one git connects to. No character that ends a host for one
 * program and not for another (`#`, `?`, a backslash), no `%` but in `%20`, no space and no control character is in it,
 * not even in the user or the password, which are not compared.
 */
const USER = '[A-Za-z0-9][A-Za-z0-9._-]*';
const PASSWORD = '[A-Za-z0-9._~-]*';
const HOST = '[A-Za-z0-9][A-Za-z0-9-]*(?:\\.[A-Za-z0-9][A-Za-z0-9-]*)*';
const PORT = '[1-9][0-9]{0,4}';
/** A name in a path: letters without accents, digits, `.`, `_`, `-`, and a space written as %20. Never `.` or `..`. */
const NAME = '(?!\\.{1,2}(?:/|$))(?:[A-Za-z0-9._-]|%20)+';
const PATH = `${NAME}(?:/${NAME})*`;
const FORMS = [
  { way: 'https', re: new RegExp(`^https:\\/\\/(?:${USER}(?::${PASSWORD})?@)?(?<host>${HOST})(?::(?<port>${PORT}))?/(?<path>${PATH})/?$`) },
  { way: 'ssh', re: new RegExp(`^ssh:\\/\\/(?:${USER}@)?(?<host>${HOST})(?::${PORT})?/(?<path>${PATH})/?$`) },
  // The short way to write the same. git takes a single letter before the colon for a disk on Windows.
  { way: 'ssh', re: new RegExp(`^(?:${USER}@)?(?<host>(?=[^:]{2})${HOST}):/?(?<path>${PATH})/?$`) },
];
const SITE = new RegExp(`^https:\\/\\/(?<host>${HOST})(?::(?<port>${PORT}))?(?:/(?:${PATH}/?)?)?$`, 'i');
const hostIn = ({ host, port }) => `${host}${port && port !== '443' ? `:${port}` : ''}`.toLowerCase();

/** One text for an address, or null when it has none of the forms. Platforms do not tell capitals apart. */
function oneForm(address) {
  for (const { way, re } of FORMS) {
    const parts = re.exec(address)?.groups;
    if (parts) return `${way}://${hostIn(parts)}/${parts.path.replace(/\.git$/, '')}`.toLowerCase();
  }
  return null;
}
/** The host of an https address without a user, or null. */
const hostOf = (address) => { const parts = SITE.exec(address)?.groups; return parts ? hostIn(parts) : null; };

export function repositoryOf(forge, platforms) {
  const platform = forge && Object.hasOwn(platforms.forge, forge.provider) ? platforms.forge[forge.provider] : null;
  if (!platform || !forge.repository) return null;
  const site = forge.site?.replace(/\/$/, '') ?? null;
  const values = {
    site, host: site && new URL(site).hostname, repository: forge.repository,
    folder: forge.repository.slice(0, forge.repository.lastIndexOf('/')), name: forge.repository.slice(forge.repository.lastIndexOf('/') + 1),
  };
  const known = new Set(platform.addresses[site ? 'ownServer' : 'public'].map((a) => oneForm(a.replace(/\{(\w+)\}/g, (_, k) => values[k]?.replaceAll(' ', '%20')))).filter(Boolean));
  const hosts = new Set([...known].map(hostOf).filter(Boolean));
  return {
    key: [forge.provider, site ?? '', forge.repository].join(' ').toLowerCase(),
    name: `${forge.repository} on ${values.host ?? platform.name}`,
    accepts: (address) => known.has(oneForm(address)),
    ofItsHost: (address) => hosts.has(hostOf(address)),
  };
}
