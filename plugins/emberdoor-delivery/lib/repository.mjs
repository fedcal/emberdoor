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
const FORMS = [
  // The part before @ is not looked at: it says who asks, not where.
  { way: 'https', re: /^https:\/\/(?:[^/@\s]*@)?([A-Za-z0-9.-]+(?::\d{1,5})?)\/(.+)$/ },
  { way: 'ssh', re: /^ssh:\/\/(?:[A-Za-z0-9._][A-Za-z0-9._-]*@)?([A-Za-z0-9.-]+)(?::\d{1,5})?\/(.+)$/ },
  { way: 'ssh', re: /^(?:[A-Za-z0-9._][A-Za-z0-9._-]*@)?([A-Za-z0-9.-]{2,}):(?!\/\/)\/?(.+)$/ },
];
/** What the schema lets a repository be called, so nothing that a server could read in another way. */
const PART = /^(?!\.{1,2}$)[^\u0000-\u001f\u007f/\\?#%:@"<>|*]+$/;

/** One text for an address, or null when it is not a plain https or ssh one. Platforms do not tell capitals apart. */
function oneForm(address) {
  for (const { way, re } of FORMS) {
    const m = re.exec(address);
    if (!m) continue;
    const parts = m[2].replaceAll('%20', ' ').replace(/\/$/, '').replace(/\.git$/, '').split('/');
    return parts.every((p) => PART.test(p)) ? `${way}://${m[1].replace(/:443$/, '')}/${parts.join('/')}`.toLowerCase() : null;
  }
  return null;
}

const HTTPS = /^https:\/\/([a-z0-9.-]+(?::\d{1,5})?)(?:\/[^\s?#@*]*)?$/i;
/** The host of a plain https address in one form, or null. */
const hostOf = (address) => HTTPS.exec(address)?.[1].replace(/:443$/, '').toLowerCase() ?? null;

export function repositoryOf(forge, platforms) {
  const platform = forge && Object.hasOwn(platforms.forge, forge.provider) ? platforms.forge[forge.provider] : null;
  if (!platform || !forge.repository) return null;
  const site = forge.site?.replace(/\/$/, '') ?? null;
  const values = {
    site, host: site && new URL(site).hostname, repository: forge.repository,
    folder: forge.repository.slice(0, forge.repository.lastIndexOf('/')), name: forge.repository.slice(forge.repository.lastIndexOf('/') + 1),
  };
  const known = new Set(platform.addresses[site ? 'ownServer' : 'public'].map((a) => oneForm(a.replace(/\{(\w+)\}/g, (_, k) => values[k]))).filter(Boolean));
  const hosts = new Set([...known].map(hostOf).filter(Boolean));
  return {
    key: [forge.provider, site ?? '', forge.repository].join(' ').toLowerCase(),
    name: `${forge.repository} on ${values.host ?? platform.name}`,
    accepts: (address) => known.has(oneForm(address)),
    ofItsHost: (address) => hosts.has(hostOf(address)),
  };
}
