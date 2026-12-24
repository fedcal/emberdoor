// One ufw rule, read once into fields, from `ufw status verbose` or `ufw show added`. The grammar is
// closed: a row with anything it does not cover is null, "not understood", and never half read. The
// comment is cut off first and never looked at. The fields are all the questions may use:
//   { action, direction: in|out|fwd, iface, source, dest, ports: [[from, to]], protos, families }
// source and dest are null for everywhere; families says whether the row is for IPv4, IPv6 or both.
import { isIPv4, isIPv6 } from 'node:net';

export const LAST_PORT = 65535;
const ALL_PORTS = Object.freeze([[1, LAST_PORT]]);
const BOTH_PROTOS = Object.freeze(['tcp', 'udp']);
const BOTH_FAMILIES = Object.freeze(['v4', 'v6']);
const OTHER_PROTOS = ['esp', 'ah', 'gre', 'igmp'];
const PORT_LIST = /^(\d{1,5}(?:[,:]\d{1,5})*)(?:\/(tcp|udp))?$/;
const APPS = { openssh: '22/tcp', ssh: '22/tcp' };
const EVERYWHERE = ['0.0.0.0/0', '::/0'];
const IFACE = /^[\w.@+:-]{1,15}$/;

/** "22,80:90/tcp" as { ranges, proto }, or null. */
function portList(text) {
  const m = PORT_LIST.exec(APPS[text.toLowerCase()] ?? text);
  if (!m) return null;
  const ranges = m[1].split(',').map((part) => part.split(':').map(Number)).map(([from, to = from, more]) => (more === undefined ? [from, to] : [0, 0]));
  return ranges.every(([from, to]) => from >= 1 && from <= to && to <= LAST_PORT) ? { ranges, proto: m[2] ?? null } : null;
}

/** An address or a network as { address, family }; address null when it is every address of the family. */
function addressOf(text) {
  const [ip, length, more] = text.split('/');
  const family = isIPv4(ip) ? 'v4' : isIPv6(ip) ? 'v6' : null;
  const longest = family === 'v4' ? 32 : 128;
  if (!family || more !== undefined || (length !== undefined && !(/^\d{1,3}$/.test(length) && Number(length) <= longest))) return null;
  return { address: EVERYWHERE.includes(text) ? null : text, family };
}

/** The families a row is for, from what its fields name; null when they name both, which no rule does. */
function familiesOf(named) {
  const found = new Set(named.filter(Boolean));
  if (found.size > 1) return null;
  return found.size ? [...found] : null;
}

function statusTo(text) {
  let rest = text;
  let iface = null;
  const on = / on (\S+)$/.exec(rest);
  if (on) {
    if (!IFACE.test(on[1])) return null;
    [iface, rest] = [on[1], rest.slice(0, on.index)];
  }
  let marked = false;
  const profile = / \(([\w.+-]+(?: [\w.+-]+)*)( \(v6\))?\)$/;
  if (rest.endsWith(' (v6)')) [marked, rest] = [true, rest.slice(0, -5)];
  const named = profile.exec(rest);
  if (named && named[1] !== 'v6') [marked, rest] = [marked || Boolean(named[2]), rest.slice(0, named.index)];
  const all = /^Anywhere(?:\/(tcp|udp))?$/.exec(rest);
  if (all) return named ? null : { iface, marked, dest: null, ports: ALL_PORTS, proto: all[1] ?? null };
  const words = rest.split(' ');
  const ports = portList(words.at(-1));
  if (ports && words.length <= 2) {
    const dest = words.length === 2 ? addressOf(words[0]) : null;
    return words.length === 2 && !dest ? null : { iface, marked, dest, ports: ports.ranges, proto: ports.proto };
  }
  const dest = !named && words.length === 1 ? addressOf(rest) : null;
  return dest ? { iface, marked, dest, ports: ALL_PORTS, proto: null } : null;
}

function statusFrom(text, direction) {
  let rest = text.replace(/ \((?:log|log-all)\)$/, '');
  const on = / on (\S+)$/.exec(rest);
  if (on) {
    if (direction === 'in' || !IFACE.test(on[1])) return null;
    rest = rest.slice(0, on.index);
  }
  const marked = rest.endsWith(' (v6)');
  if (marked) rest = rest.slice(0, -5);
  const all = /^Anywhere(?:\/(tcp|udp))?$/.exec(rest);
  if (all) return { marked, source: null, anywhere: true, proto: all[1] ?? null };
  const source = addressOf(rest);
  return source ? { marked, source, proto: null } : null;
}

/** A row of the table of `ufw status verbose`. */
export function statusRow(line) {
  // The comment goes first: nothing after it may change what the row says.
  const text = line.replace(/\s+/g, ' ').split(' #')[0].trim();
  const m = /^(.+?) (ALLOW|DENY|REJECT|LIMIT) (IN|OUT|FWD) (.+)$/.exec(text);
  if (!m) return null;
  const direction = m[3].toLowerCase();
  const to = statusTo(m[1]);
  const from = to && statusFrom(m[4], direction);
  // ufw marks both ends of a rule for IPv6 that names no address, and one protocol at both ends.
  if (!from || (from.anywhere && to.marked !== from.marked) || (from.proto && to.proto && from.proto !== to.proto)) return null;
  const proto = to.proto ?? from.proto;
  const marked = to.marked || from.marked;
  const families = familiesOf([marked ? 'v6' : null, to.dest?.family, from.source?.family]) ?? (marked || to.dest || from.source ? null : ['v4']);
  if (!families) return null;
  return {
    action: m[2].toLowerCase(), direction, iface: to.iface, source: from.source?.address ?? null, dest: to.dest?.address ?? null,
    ports: to.ports, protos: proto ? [proto] : BOTH_PROTOS, families,
  };
}

/** "from A to B port 22 proto tcp", in any order. */
function clauses(words) {
  const found = {};
  let side = null;
  for (let i = 0; i < words.length; i += 2) {
    const [word, value] = [words[i], words[i + 1]];
    if (value === undefined) return null;
    let key = word;
    if (word === 'from' || word === 'to') side = word;
    else if ((word === 'port' || word === 'app') && side === 'to') key = 'port';
    else if (word !== 'proto') return null; // a port of the source is not read
    if (found[key] !== undefined) return null;
    found[key] = value;
  }
  const [source, dest] = ['from', 'to'].map((k) => (found[k] === undefined || found[k] === 'any' ? null : addressOf(found[k])));
  if ((found.from ?? 'any') !== 'any' && !source) return null;
  if ((found.to ?? 'any') !== 'any' && !dest) return null;
  const ports = found.port === undefined ? { ranges: ALL_PORTS, proto: null } : portList(found.port);
  const proto = found.proto === undefined || found.proto === 'any' ? null : found.proto;
  if (!ports || (proto && !BOTH_PROTOS.includes(proto) && !OTHER_PROTOS.includes(proto))) return null;
  if (proto && ports.proto && proto !== ports.proto) return null;
  return { source, dest, ports: ports.ranges, proto: proto ?? ports.proto };
}

/** The words before the ports: direction, interfaces and logging. */
function head(words, route) {
  let rest = words;
  let direction = route ? 'fwd' : 'in';
  let iface = null;
  for (const way of route ? ['in', 'out'] : [rest[0] === 'out' ? 'out' : 'in']) {
    if (rest[0] !== way) continue;
    if (!route) direction = way;
    rest = rest.slice(1);
    if (rest[0] !== 'on') continue;
    if (!IFACE.test(rest[1] ?? '')) return null;
    [iface, rest] = [rest[1], rest.slice(2)];
  }
  if (rest[0] === 'log' || rest[0] === 'log-all') rest = rest.slice(1);
  return { direction, iface, rest };
}

/** A line of `ufw show added`. */
export function addedRow(line) {
  // The comment goes first, and it is the last thing on the line.
  const cut = line.indexOf(" comment '");
  if (cut >= 0 && !line.endsWith("'")) return null;
  const words = (cut < 0 ? line : line.slice(0, cut)).trim().split(/\s+/).map((w) => w.replace(/^'([^']*)'$/, '$1'));
  const route = words[1] === 'route';
  const [program, action, ...after] = route ? [words[0], ...words.slice(2)] : words;
  if (program !== 'ufw' || !/^(allow|deny|reject|limit)$/.test(action ?? '')) return null;
  const start = head(after, route);
  if (!start) return null;
  const { direction, iface, rest } = start;
  let read;
  if (rest.length > 1) read = clauses(rest);
  else if (rest.length === 1) {
    const ports = portList(rest[0]);
    read = ports && { source: null, dest: null, ports: ports.ranges, proto: ports.proto };
  } else read = iface ? { source: null, dest: null, ports: ALL_PORTS, proto: null } : null;
  if (!read) return null;
  const named = [read.source?.family, read.dest?.family];
  const families = familiesOf(named) ?? (named.some(Boolean) ? null : BOTH_FAMILIES);
  if (!families) return null;
  const protos = read.proto === null ? BOTH_PROTOS : BOTH_PROTOS.filter((p) => p === read.proto);
  return { action, direction, iface, source: read.source?.address ?? null, dest: read.dest?.address ?? null, ports: read.ports, protos, families };
}
