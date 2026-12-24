// Reads what ufw says: `ufw status verbose` while it runs, `ufw show added` for the rules that wait
// for it to be turned on. The first rule that matches a port decides (ufw(8)). Only words read here
// are understood: a rule with another one is kept as unknown, so the answer about a port can be "not
// known" and never a guess. A rule may be limited to an interface, a source or an address: it never
// answers for everybody, and its limit is said.

const PORTS = /^\d{1,5}(?:[,:]\d{1,5})*(?:\/(tcp|udp))?$/;
const NAMES = { openssh: '22/tcp', ssh: '22/tcp' };
const EVERYWHERE = /^(any|anywhere|0\.0\.0\.0\/0|::\/0)$/i;

const LAST_PORT = 65535;
const EVERY_PORT = { ranges: [[1, LAST_PORT]], proto: null };

/** "22,80:90/tcp" as { ranges, proto }, or null when the text is not a list of ports. */
function portsOf(text) {
  const spec = NAMES[text.toLowerCase()] ?? text;
  const m = PORTS.exec(spec);
  if (!m) return null;
  const ranges = spec.replace(/\/.*$/, '').split(',').map((r) => r.split(':').map(Number)).map(([from, to = from]) => [from, to]);
  return { ranges, proto: m[1] ?? null };
}

/** Do these ranges together hold every port? */
function holdAll(ranges) {
  let next = 1;
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    if (from > next) break;
    next = Math.max(next, to + 1);
  }
  return next > LAST_PORT;
}

const ADDRESS = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f]*:[0-9a-f:.]*)(\/\d{1,3})?$/i;
const LOOPBACK = /^(127(\.\d{1,3}){3}|::1)(\/\d{1,3})?$/;

/**
 * One rule, or null when it cannot decide about a connection from another machine. `covers` null means
 * the ports are not known; `limits` are the words for what narrows the rule; `v6` marks a rule for
 * IPv6 alone.
 */
function rule(action, ports, { iface = null, source = 'Anywhere', address = 'Anywhere', unknown = false, v6 = false } = {}) {
  if (iface === 'lo' || LOOPBACK.test(source) || LOOPBACK.test(address)) return null;
  const limits = [
    ...(iface ? [`on ${iface}`] : []),
    ...(EVERYWHERE.test(source) ? [] : [`from ${source}`]),
    ...(EVERYWHERE.test(address) ? [] : [`to ${address}`]),
  ];
  // The way in this check follows is TCP over IPv4, or a rule that holds for both protocols.
  const covers = ports && ((port) => ports.proto !== 'udp' && ports.ranges.some(([from, to]) => port >= from && port <= to));
  return { opens: /^(allow|limit)$/i.test(action), covers, ports, limits, unknown, v6 };
}
const unreadRule = () => rule('deny', null);

function statusRule(line) {
  const squeezed = line.replace(/\s+/g, ' ').trim();
  const v6 = squeezed.includes(' (v6)');
  const m = /^(.+?) (ALLOW|DENY|REJECT|LIMIT)(?: (IN|OUT|FWD))? (.+?)(?: #.*)?$/.exec(squeezed.replaceAll(' (v6)', ''));
  if (!m) return unreadRule();
  const [, to, action, direction, rest] = m;
  if (direction === 'OUT' || direction === 'FWD') return null;
  const source = rest.replace(/ \((log|log-all)\)$/, '');
  const sourceRead = EVERYWHERE.test(source) || ADDRESS.test(source);
  const on = / on (\S+)$/.exec(to);
  const target = (on ? to.slice(0, on.index) : to).replace(/ \([^)]*\)$/, '');
  const where = { iface: on?.[1] ?? null, source: sourceRead ? source : 'Anywhere', unknown: !sourceRead, v6 };
  const all = /^Anywhere(?:\/(tcp|udp))?$/.exec(target);
  if (all) return rule(action, { ...EVERY_PORT, proto: all[1] ?? null }, where);
  const parts = target.split(' ');
  const ports = portsOf(parts.at(-1));
  if (ports && parts.length === 1) return rule(action, ports, where);
  if (ports && parts.length === 2 && ADDRESS.test(parts[0])) return rule(action, ports, { ...where, address: parts[0] });
  // An address with no port covers every port of that address.
  return ADDRESS.test(target) ? rule(action, EVERY_PORT, { ...where, address: target }) : rule(action, null, where);
}

export function readStatus(lines) {
  const state = /^Status: (active|inactive)$/.exec(lines[0] ?? '')?.[1];
  if (!state) return null;
  if (state === 'inactive') return { active: false };
  const incoming = lines.map((l) => /^Default: (allow|deny|reject) \(incoming\)/.exec(l)?.[1]).find(Boolean);
  if (!incoming) return null;
  const start = lines.findIndex((l) => /^--\s+-+\s+-+$/.test(l));
  // Without the table, a line that holds a rule was never read.
  if (start < 0 && lines.some((l) => /\b(ALLOW|DENY|REJECT|LIMIT)\b/.test(l))) return null;
  return { active: true, incoming, rules: start < 0 ? [] : lines.slice(start + 1).map(statusRule).filter(Boolean) };
}

/** "from A port 1 to B port 22 proto tcp", in any order, or null when a word is not one of these. */
function clauses(words) {
  const found = { source: 'any', address: 'any', port: undefined, proto: undefined, sourcePort: false };
  let side = null;
  for (let i = 0; i < words.length; i += 2) {
    const [word, value] = [words[i], words[i + 1]];
    if (value === undefined) return null;
    if (word === 'proto') found.proto = value;
    else if ((word === 'from' || word === 'to') && (EVERYWHERE.test(value) || ADDRESS.test(value))) {
      side = word;
      found[word === 'from' ? 'source' : 'address'] = value;
    } else if ((word === 'port' || word === 'app') && side === 'to') found.port = value;
    else if ((word === 'port' || word === 'app') && side === 'from') found.sourcePort = true;
    else return null;
  }
  return found;
}

function addedRule(line) {
  const words = (line.match(/'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^'|'$/g, ''));
  const [program, first] = words;
  if (program !== 'ufw') return unreadRule();
  if (first === 'route') return null;
  if (!/^(allow|deny|reject|limit)$/.test(first ?? '')) return unreadRule();
  let rest = words.slice(2);
  const comment = rest.indexOf('comment');
  if (comment >= 0) rest = rest.slice(0, comment);
  if (rest[0] === 'out') return null;
  if (rest[0] === 'in') rest = rest.slice(1);
  let iface = null;
  if (rest[0] === 'on') {
    iface = rest[1] ?? null;
    rest = rest.slice(2);
  }
  rest = rest.filter((w) => w !== 'log' && w !== 'log-all');
  if (rest.length === 1) return rule(first, portsOf(rest[0]), { iface });
  const read = clauses(rest);
  if (!read) return unreadRule();
  if (read.proto !== undefined && read.proto !== 'tcp' && read.proto !== 'any') return null;
  const ports = read.port === undefined ? EVERY_PORT : portsOf(read.port);
  return rule(first, ports, { iface, source: read.source, address: read.address, unknown: read.sourcePort });
}

/** The rules somebody added, whether the firewall runs or not. Null when this is not that report. */
export function readAdded(lines) {
  if (!/^Added user rules/.test(lines[0] ?? '')) return null;
  return lines.slice(1).filter((l) => l !== '(None)').map(addedRule).filter(Boolean);
}

/**
 * Does a new connection to this port get in, wherever it comes from? { open, only, except }: open is
 * true, false or null (not known); `only` holds the limits of the rules that let in some, `except`
 * those of the rules that turn some away. With either of them the answer is null.
 */
export function portAnswer(rules, port, incoming) {
  let unread = false;
  const only = [];
  const except = [];
  const answer = (open) => {
    const plain = open ? !except.length : !only.length;
    return { open: unread || !plain ? null : open, only, except };
  };
  for (const r of rules.filter((x) => !x.v6)) {
    if (!r.covers) { unread = true; continue; }
    if (!r.covers(Number(port))) continue;
    if (r.unknown) { unread = true; continue; }
    if (r.limits.length) (r.opens ? only : except).push(r.limits.join(' '));
    else return answer(r.opens);
  }
  return answer(incoming === 'allow');
}

const FAMILIES = [false, true].flatMap((v6) => ['tcp', 'udp'].map((proto) => ({ v6, proto })));

/**
 * What the rules leave open to the outside: { open } when rules for everybody hold every port, in one
 * piece or several; { unread } when a rule was not understood; { limited } the limits of rules that
 * would hold every port if those limits let everybody through. Only all three empty means closed.
 */
export function openness(rules) {
  const limited = new Set();
  let open = false;
  for (const { v6, proto } of FAMILIES) {
    const mine = rules.filter((r) => r.v6 === v6 && r.ports && !r.unknown && [null, proto].includes(r.ports.proto));
    const everybody = [];
    for (const r of mine) {
      if (r.limits.length) continue;
      if (r.opens) everybody.push(...r.ports.ranges);
      else if (holdAll(r.ports.ranges)) break; // nothing after it is ever reached
    }
    const opening = mine.filter((r) => r.opens);
    if (holdAll(everybody)) open = true;
    else if (holdAll(opening.flatMap((r) => r.ports.ranges))) opening.forEach((r) => r.limits.length && limited.add(r.limits.join(' ')));
  }
  return { open, unread: rules.some((r) => !r.covers || r.unknown), limited: [...limited] };
}
