/**
 * Is a target inside a written scope and outside its exclusions? Text only: no name is ever resolved
 * and nothing is contacted. "Covered" needs proof. What can be read in two ways, and what cannot be compared
 * (a name against an address, version 4 against version 6), is a doubt and never a pass.
 *
 *   parseTarget(text, ip)       { kind: 'net'|'host'|'url', ... } or { unclear: why }
 *   parseExclusion(text, ip)    the same, or { kind: 'path' }; it must begin with host:, address:, range: or path:
 *   covers(scope, target, ip)   the whole target is inside this scope entry
 *   judgeTargets({ inScope, outOfScope, prohibited, targets, addresses, activity }, ip)   { reasons, notes }
 *
 * `addresses` is the owner's reply: "name = every address it has". `ip` holds parseCidr, cidrContains and cidrOverlaps.
 */

import { namesSystems, readOneWay, systemsIn } from './words.mjs';

const EMBEDDED =['::ffff:0:0/96', '64:ff9b::/96', '64:ff9b:1::/48', '2002::/16', '2001::/32']; // version 6 forms that hold an IPv4 address
const HOST = /^(?=.{1,253}$)[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*$/;
const LAST_LABEL = /^([a-z]{2,63}|xn--[a-z0-9-]+)$/;
const WEB = /^https?:\/\/(\[[0-9a-f:.]+\]|[^/?#:@[\]]+)(:\d{1,5})?(?=[/?#]|$)/i;
/** Kinds of activity that ask a machine for its open ports or radio, and never for a web path. */
const NO_PATHS = ['network-scanning', 'wireless-testing'];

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
  // Two halves are the whole again. No owner of a system signs for more than this, and wider blocks can be written as several.
  if (prefix < (version === 6 ? 16 : 8)) return unclear(`it is wider than ${version === 6 ? '/16' : '/8'}: write the blocks the owner of the systems really has`);
  if (version === 6 && EMBEDDED.some((m) => truth(ip.cidrOverlaps(m, text)))) return unclear('write the IPv4 address itself');
  return { kind: 'net', net: text, version, one: prefix === (version === 6 ? 128 : 32) };
}

function parseHost(raw) {
  const host = raw.toLowerCase().replace(/\.$/, '');
  if (!HOST.test(host)) return unclear('it is not an address, a full host name or a web address');
  const labels = host.split('.');
  // "3221225985", "192.0.2.1-20" and "0xC0.0.2.1" look like names and are read as addresses by some tools.
  if (labels.length === 1) return unclear('one word or one number is not a full host name: write the whole name, or the address');
  if (!LAST_LABEL.test(labels.at(-1))) return unclear('it looks like a number or a range: write each address or a block');
  return { kind: 'host', host };
}

/** The path as written, not as a reader tidies it: "/a/../b" and "/%61" name something else than they seem. */
function pathProblem(written) {
  const twoWays = 'its path can be read in two ways: write it plainly, with no "..", "//", ";" or encoded letters';
  if (/%[0-7]|\/\/|;|(^|\/)\.{1,2}(\/|$)/i.test(written)) return twoWays;
  let plain;
  try { plain = decodeURIComponent(written); } catch { return twoWays; }
  return plain.normalize('NFKC') === plain ? null : twoWays;
}

function parseUrl(text, ip) {
  if (!/^https?:/i.test(text)) return unclear('only http and https addresses can be compared');
  const written = WEB.exec(text);
  let url;
  try { url = new URL(text); } catch { return unclear('the web address cannot be read'); }
  if (!written) return unclear('its host cannot be read in one way: write a plain address or a full name, with no user name');
  const bare = written[1].replace(/^\[|\]$/g, '');
  const at = parseNet(bare, ip) ?? parseHost(bare);
  if (at.unclear) return at;
  // A second look, for a way of writing a host that the two readers above do not know: no case is known today.
  if (at.version !== 6 && url.hostname.replace(/\.$/, '') !== bare.toLowerCase().replace(/\.$/, '')) return unclear('its host is read differently from how it is written');
  const problem = pathProblem(text.slice(written[0].length).replace(/[?#].*$/s, ''));
  if (problem) return unclear(problem);
  return { kind: 'url', at, origin: `${url.protocol}//${url.host.replace(/\.(?=:|$)/, '')}`, path: url.pathname, extra: /[?#]/.test(text) };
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

function parsePath(text) {
  if (/[^\x21-\x7e]|[*\\?#]/.test(text)) return unclear('a path is written plainly, with no wildcard, ? or #');
  const problem = pathProblem(text);
  return problem ? unclear(problem) : { kind: 'path', path: new URL(text, 'http://path.invalid').pathname };
}

export function parseExclusion(raw, ip) {
  const said = /^(host|address|range|path):\s*(\S.*)$/.exec(String(raw).trim());
  if (!said) return unclear('it does not say what it is: begin with host:, address:, range: or path:');
  const [, kind, value] = said;
  const got = kind === 'path' && value.startsWith('/') ? parsePath(value) : parseTarget(value, ip);
  if (got.unclear) return got;
  if (got.extra) return unclear('an exclusion takes no ? or #');
  const right = { host: got.kind === 'host', address: got.kind === 'net' && got.one, range: got.kind === 'net' && value.includes('/'), path: got.kind === 'url' || got.kind === 'path' }[kind];
  return right ? got : unclear(`it is not written as ${{ host: 'a full host name', address: 'one address', range: 'a block such as 192.0.2.8/29', path: 'a path such as /payments, or a web address' }[kind]}`);
}

/** One line of the owner's reply: "shop.example.com = 192.0.2.3, 2001:db8::3", or "2001:db8::/64 = none". */
function parseReply(raw, ip) {
  const said = /^(?!.*[\n\r\u2028\u2029])(\S+)\s*=\s*(\S.*)$/.exec(String(raw).trim());
  if (!said) return unclear('write a name or an address, =, and every other address it has');
  const of = parseTarget(said[1], ip);
  if (of.unclear || of.kind === 'url') return unclear(of.unclear ?? 'write the host name, not a web address');
  if (said[2] === 'none') return of.kind === 'net' ? { of, nets: [] } : unclear('a name has at least one address');
  const nets = said[2].split(/[\s,]+/).filter(Boolean).map((x) => parseNet(x, ip) ?? unclear(`${x} is not an address`));
  return nets.find((n) => n.unclear) ?? { of, nets };
}

const under = (path, prefix) => path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`);
/** Exclusions ignore letter case, a closing slash and a closing dot: missing one is worse than refusing one too many. */
const loose = (path) => decodeURIComponent(path).normalize('NFC').toLowerCase().replace(/(?<!\.)\.+(?=\/|$)/g, '').replace(/(?<!\/)\/+$/, '');
const meet = (a, b) => under(loose(a), loose(b)) || under(loose(b), loose(a));
const placeOf = (x) => (x.kind === 'url' ? x.at : x);

export function covers(scope, target, ip) {
  const at = placeOf(target);
  if (scope.kind === 'net') return at.kind === 'net' && truth(ip.cidrContains(scope.net, at.net));
  if (scope.kind === 'host') return at.kind === 'host' && at.host === scope.host;
  return target.kind === 'url' && target.origin === scope.origin && under(target.path, scope.path);
}

const samePlace = (a, b, ip) => a.kind === b.kind && (a.kind === 'host' ? a.host === b.host : truth(ip.cidrOverlaps(a.net, b.net)));

/** Is there a reply about the whole of this place? A reply about one address of a block says nothing of the others. */
const toldAbout = (at, replies, ip) => replies.some(({ of }) => of.kind === at.kind && (at.kind === 'host' ? of.host === at.host : truth(ip.cidrContains(of.net, at.net))));

/**
 * Every name and address that the replies join to a place, through as many of them as it takes: "a = 1" and "1 = 2" say
 * that a is 2. With `below`, a reply about a name under this one counts as well.
 */
function joinedTo(at, { replies, below }, ip) {
  const starts = (m) => samePlace(m, at, ip) || (below && at.kind === 'host' && m.kind === 'host' && m.host.endsWith(`.${at.host}`));
  let found = [at];
  let left = replies.filter((r) => r.nets.length).map((r) => [r.of, ...r.nets]); // "= none" joins nothing
  for (;;) {
    const next = left.filter((members) => members.some((m) => starts(m) || found.some((f) => samePlace(m, f, ip))));
    if (!next.length) return found;
    found = [...found, ...next.flat()];
    left = left.filter((members) => !next.includes(members));
  }
}

/** Does any part of the target lie inside the exclusion? 'yes', 'no', or 'unknown' when only the owner can say. */
function relation(exclusion, target, { replies, activity }, ip) {
  if (exclusion.kind === 'path') {
    if (target.kind === 'url') return meet(exclusion.path, target.path) ? 'yes' : 'no';
    return NO_PATHS.includes(activity) ? 'no' : 'yes';
  }
  const bothWeb = exclusion.kind === 'url' && target.kind === 'url';
  if (bothWeb && !meet(exclusion.path, target.path)) return 'no';
  const [a, b] = [placeOf(exclusion), placeOf(target)];
  // An excluded name takes the names below it along. For an excluded page that holds for web targets.
  const below = exclusion.kind === 'host' || bothWeb;
  if (below && a.kind === 'host' && b.kind === 'host' && b.host.endsWith(`.${a.host}`)) return 'yes';
  const [x, y] = [joinedTo(a, { replies, below }, ip), joinedTo(b, { replies }, ip)];
  if (x.some((n) => y.some((m) => samePlace(n, m, ip)))) return 'yes';
  if (a.kind === 'host' && b.kind === 'host') return 'no';
  const [xTold, yTold] = [a, b].map((at) => toldAbout(at, replies, ip));
  if ((a.kind === 'host' && !xTold) || (b.kind === 'host' && !yTold)) return 'unknown';
  return a.kind === 'net' && b.kind === 'net' && a.version !== b.version && !xTold && !yTold ? 'unknown' : 'no';
}

/** The whole of a system named in words lies inside one written exclusion. */
function insideExclusion(exclusion, named, ip) {
  if (exclusion.kind === 'path') return named.kind === 'url' && under(loose(named.path), loose(exclusion.path));
  if (exclusion.kind === 'url') return named.kind === 'url' && named.origin === exclusion.origin && under(loose(named.path), loose(exclusion.path));
  const at = placeOf(named);
  if (exclusion.kind === 'net') return at.kind === 'net' && truth(ip.cidrContains(exclusion.net, at.net));
  return at.kind === 'host' && (at.host === exclusion.host || at.host.endsWith(`.${exclusion.host}`));
}

/**
 * A limit written in words can refuse a target and never clears one: `named` are the systems it can read, `doubt` says
 * why the sentence settles nothing, or is null when all of it is read in one way and written as an exclusion too.
 */
function readWords(sentence, excluded, ip) {
  if (!namesSystems(sentence)) return { named: [], doubt: null };
  const all = systemsIn(sentence).map((text) => ({ text, words: true, ...parseTarget(text, ip) }));
  const named = all.filter((n) => !n.unclear);
  const missing = named.find((n) => !excluded.some((x) => insideExclusion(x, n, ip)));
  const certain = all.length === named.length && readOneWay(sentence, (w) => !parseTarget(w, ip).unclear);
  const why = certain ? missing && `${missing.text} is not written in outOfScope` : 'it speaks of systems and can be read in more than one way, for example as a range';
  return { named, doubt: why ? `prohibited says ${JSON.stringify(sentence)}: ${why}. Write each system in outOfScope, a range as blocks, and leave it out of these words` : null };
}

function judgeTarget(t, { scope, excluded, doubts, ...more }, ip) {
  const against = excluded.map((x) => ({ x, is: relation(x, t, more, ip) }));
  const hit = against.find((r) => r.is === 'yes');
  if (hit) return [{ rule: 'target-excluded', message: `${t.text} touches ${hit.x.text}, which is out of scope` }];
  if (!scope.some((s) => covers(s, t, ip))) return [{ rule: 'target-not-in-scope', message: `${t.text} is not inside anything written in scope` }];
  // A system named in words is either a doubt already or inside a written exclusion, which asks this question itself.
  return [...doubts.map((message) => ({ rule: 'scope-not-clear', message })), ...against.filter((r) => r.is === 'unknown' && !r.x.words).map(({ x }) => ({
    rule: 'same-machine-not-known', message: `${t.text} may be the same machine as ${x.text}, which is out of scope: a name and an address, or two kinds of address, cannot be compared. Ask the owner and record the reply in addresses`,
  }))];
}

export function judgeTargets({ inScope, outOfScope = [], prohibited = [], targets, addresses = [], activity = null }, ip) {
  const reasons = [];
  const read = (list, parser, rule, what) => list.flatMap((text) => {
    const t = parser(text, ip);
    const why = t.unclear ?? (what === 'in scope,' && t.extra ? 'a scope entry stands for a path, so it takes no ? or #' : null);
    if (why) reasons.push({ rule, message: `${what} ${JSON.stringify(text)}: ${why}` });
    return why ? [] : [{ text, ...t }];
  });
  const scope = read(inScope, parseTarget, 'scope-not-clear', 'in scope,');
  const written = read(outOfScope, parseExclusion, 'scope-not-clear', 'out of scope,');
  const words = prohibited.map((sentence) => readWords(sentence, written, ip));
  const excluded = [...written, ...words.flatMap((w) => w.named)];
  const doubts = words.map((w) => w.doubt).filter(Boolean);
  const replies = read(addresses, parseReply, 'scope-not-clear', 'addresses,');
  const wanted = read(targets, parseTarget, 'target-not-clear', 'target');
  reasons.push(...wanted.flatMap((t) => judgeTarget(t, { scope, excluded, doubts, replies, activity }, ip)));
  const names = (list) => list.some((x) => placeOf(x).kind === 'host');
  const notes = [];
  if (!outOfScope.length) notes.push('Nothing is written as out of scope. Ask the owner whether that is right.');
  if (names(wanted) && names(excluded)) notes.push('Two different names are taken as two different systems, and no name is looked up. Ask the owner when they may be one machine.');
  if (excluded.some((x) => x.kind === 'path') && NO_PATHS.includes(activity)) notes.push('An excluded path concerns web requests: this kind of activity must send none.');
  return { reasons, notes };
}
