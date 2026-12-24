/**
 * Is a target inside a written scope and outside its exclusions? Text only: no name is ever resolved
 * and nothing is contacted. What can be read in two ways is refused, because a person reads it in one
 * way and a tool may read it in the other.
 *
 *   parseTarget(text, ip)                     { kind: 'net'|'host'|'url', ... } or { unclear: why }
 *   covers(scope, target, ip)                 the whole target is inside this scope entry
 *   touches(exclusion, target, ip)            any part of the target is inside this exclusion
 *   judgeTargets({ inScope, outOfScope, targets }, ip)   { reasons, notes }
 *
 * `ip` holds the kernel's parseCidr, cidrContains and cidrOverlaps.
 */

const MAPPED = ['::ffff:0:0/96', '64:ff9b::/96']; // IPv4 addresses written as IPv6
const HOST = /^(?=.{1,253}$)[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*$/;
const LAST_LABEL = /^([a-z]{2,63}|xn--[a-z0-9-]+)$/;

const unclear = (why) => ({ unclear: why });
const truth = (r) => {
  if (!r.ok) throw new Error(r.detail ?? r.reason);
  return r.value;
};

function parseNet(text, ip) {
  const got = ip.parseCidr(text);
  if (!got.ok) return null;
  const { version, prefix, hostBitsSet } = got.value;
  if (hostBitsSet) return unclear('the address does not begin the block: write one address, or the first address of the block');
  if (prefix === 0) return unclear('it means every address there is');
  if (version === 6 && MAPPED.some((m) => truth(ip.cidrOverlaps(m, text)))) return unclear('write the IPv4 address itself');
  return { kind: 'net', net: text };
}

function parseHost(raw) {
  const host = raw.toLowerCase().replace(/\.$/, '');
  if (!HOST.test(host)) return unclear('it is not an address, a full host name or a web address');
  const labels = host.split('.');
  const last = labels.at(-1);
  // "192.0.2.1-20" and "0x7f000001" look like names and are read as addresses by some tools.
  if (labels.length > 1 ? !LAST_LABEL.test(last) : !/^[a-z]/.test(last)) return unclear('it looks like a number or a range: write each address or a block');
  return { kind: 'host', host };
}

function parseUrl(text, ip) {
  let url;
  try { url = new URL(text); } catch { return unclear('the web address cannot be read'); }
  if (!['http:', 'https:'].includes(url.protocol)) return unclear('only http and https addresses can be compared');
  if (url.username || url.password) return unclear('it holds a user name: write the address without it');
  const bare = url.hostname.replace(/^\[|\]$/g, '');
  const where = parseNet(bare, ip) ?? parseHost(bare);
  if (where.unclear) return where;
  // The path as written, not as the URL reader tidies it: "/a/../b" and "/%61" name something else than they seem.
  const written = text.replace(/^[a-z]+:\/\/[^/?#]*/i, '').replace(/[?#].*$/, '');
  if (/%[0-7]|\/\/|;|(^|\/)\.{1,2}(\/|$)/i.test(written)) return unclear('its path can be read in two ways: write it plainly, with no "..", "//", ";" or encoded letters');
  return { kind: 'url', at: where, origin: `${url.protocol}//${url.host.replace(/\.(?=:|$)/, '')}`, path: url.pathname, extra: /[?#]/.test(text) };
}

export function parseTarget(raw, ip) {
  if (typeof raw !== 'string' || !raw.trim()) return unclear('it is empty');
  const text = raw.trim();
  if (/[^\x21-\x7e]/.test(text)) return unclear('it holds a space or a letter outside plain ASCII: write the xn-- form of an international name');
  if (text.includes('*')) return unclear('a wildcard does not say which systems: list them');
  if (text.includes('\\')) return unclear('it holds a backslash');
  if (text.includes('://')) return parseUrl(text, ip);
  if (/^[^:/]+:\d+$/.test(text)) return unclear('a name with a port is not comparable: write a web address, or the name alone for the whole host');
  return parseNet(text, ip) ?? parseHost(text);
}

const under = (path, prefix) => path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`);
/** Exclusions ignore letter case and a closing slash: missing one is worse than refusing one too many. */
const loose = (path) => path.toLowerCase().replace(/\/+$/, '');

export function covers(scope, target, ip) {
  const at = target.kind === 'url' ? target.at : target;
  if (scope.kind === 'net') return at.kind === 'net' && truth(ip.cidrContains(scope.net, at.net));
  if (scope.kind === 'host') return at.kind === 'host' && at.host === scope.host;
  return target.kind === 'url' && target.origin === scope.origin && under(target.path, scope.path);
}

export function touches(exclusion, target, ip) {
  const [a, b] = [exclusion, target].map((x) => (x.kind === 'url' ? x.at : x));
  if (a.kind !== b.kind) return false; // a name against an address: see the notes of judgeTargets
  const samePlace = a.kind === 'net' ? truth(ip.cidrOverlaps(a.net, b.net)) : a.host === b.host;
  if (!samePlace || exclusion.kind !== 'url' || target.kind !== 'url') return samePlace;
  const [x, y] = [loose(exclusion.path), loose(target.path)];
  return under(x, y) || under(y, x);
}

export function judgeTargets({ inScope, outOfScope = [], targets }, ip) {
  const reasons = [];
  const notes = [];
  const read = (list, rule, what) => list.flatMap((text) => {
    const t = parseTarget(text, ip);
    const why = t.unclear ?? (rule === 'scope-not-clear' && t.extra ? 'a scope entry stands for a path, so it takes no ? or #' : null);
    if (why) reasons.push({ rule, message: `${what} ${JSON.stringify(text)}: ${why}` });
    return why ? [] : [{ text, ...t }];
  });
  const scope = read(inScope, 'scope-not-clear', 'in scope,');
  const excluded = read(outOfScope, 'scope-not-clear', 'out of scope,');
  const wanted = read(targets, 'target-not-clear', 'target');
  for (const t of wanted) {
    const hit = excluded.find((x) => touches(x, t, ip));
    if (hit) reasons.push({ rule: 'target-excluded', message: `${t.text} touches ${hit.text}, which is out of scope` });
    else if (!scope.some((s) => covers(s, t, ip))) reasons.push({ rule: 'target-not-in-scope', message: `${t.text} is not inside anything written in scope` });
  }
  const kinds = (list) => new Set(list.map((x) => (x.kind === 'url' ? x.at.kind : x.kind)));
  const [names, nets] = [kinds(wanted).has('host') && kinds(excluded).has('net'), kinds(wanted).has('net') && kinds(excluded).has('host')];
  if (names || nets) notes.push('Names are not looked up. Ask the owner whether a target and an excluded entry are the same machine under a name and an address.');
  return { reasons, notes };
}
