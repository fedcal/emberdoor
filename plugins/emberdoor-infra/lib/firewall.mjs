// Reads what ufw says: `ufw status verbose` while it runs, `ufw show added` for the rules that wait
// for it to be turned on. The first rule that matches a port decides (ufw(8)). A rule that cannot be
// read is kept as unknown, so the answer about a port can be "not known" and never a guess.

const PORTS = /^\d{1,5}(?:[,:]\d{1,5})*(?:\/(tcp|udp))?$/;
const NAMES = { openssh: '22/tcp', ssh: '22/tcp' };
const EVERYWHERE = /^(any|anywhere|0\.0\.0\.0\/0)$/i;

/** "22,80:90/tcp" as a test, or null when the text is not a list of ports. */
function portTest(text) {
  const spec = NAMES[text.toLowerCase()] ?? text;
  const m = PORTS.exec(spec);
  if (!m) return null;
  if (m[1] === 'udp') return () => false;
  const ranges = spec.replace(/\/.*$/, '').split(',').map((r) => r.split(':').map(Number));
  return (port) => ranges.some(([from, to = from]) => port >= from && port <= to);
}

const rule = (action, covers, from, limited) => ({ opens: /^(allow|limit)$/i.test(action), covers, from, limited });

function statusRule(line) {
  const m = /^(.+?)\s+(ALLOW|DENY|REJECT|LIMIT)(?:\s+(IN|OUT|FWD))?\s+(.+?)(?:\s+#.*)?$/.exec(line);
  if (!m) return rule('deny', null);
  const [, to, action, direction, source] = m;
  const from = source.replace(/\s+\((log|log-all)\)$/, '');
  if (direction === 'OUT' || direction === 'FWD' || /\(v6\)/.test(to)) return null;
  const target = to.replace(/\s+on\s+\S+$/, '').replace(/\s+\([^)]*\)$/, '').trim();
  const limited = /\s+on\s+\S+$/.test(to) || !EVERYWHERE.test(from.trim());
  if (/^Anywhere(\/tcp)?$/.test(target)) return rule(action, () => true, from, limited);
  if (/^Anywhere\/udp$/.test(target)) return null;
  const parts = target.split(/\s+/);
  const ports = portTest(parts.at(-1));
  if (ports) return rule(action, ports, from, limited || parts.length > 1);
  // An address with no port covers every port of that address.
  return /^[\d.]+(\/\d+)?$/.test(target) ? rule(action, () => true, from, true) : rule(action, null, from, limited);
}

export function readStatus(lines) {
  const state = /^Status: (active|inactive)$/.exec(lines[0] ?? '')?.[1];
  if (!state) return null;
  if (state === 'inactive') return { active: false };
  const incoming = lines.map((l) => /^Default: (\w+) \(incoming\)/.exec(l)?.[1]).find(Boolean);
  if (!incoming) return null;
  const start = lines.findIndex((l) => /^--\s+-+\s+-+$/.test(l));
  return { active: true, incoming, rules: start < 0 ? [] : lines.slice(start + 1).map(statusRule).filter(Boolean) };
}

function addedRule(line) {
  const words = (line.match(/'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^'|'$/g, '')).slice(1);
  if (words[0] === 'route') return null;
  const action = words.findIndex((w) => /^(allow|deny|reject|limit)$/.test(w));
  if (action < 0) return rule('deny', null);
  let rest = words.slice(action + 1);
  const comment = rest.indexOf('comment');
  if (comment >= 0) rest = rest.slice(0, comment);
  if (rest[0] === 'out') return null;
  if (rest[0] === 'in') rest = rest.slice(1);
  const onInterface = rest[0] === 'on';
  if (onInterface) rest = rest.slice(2);
  rest = rest.filter((w) => w !== 'log' && w !== 'log-all');
  if (rest.length === 1) return rule(words[action], portTest(rest[0]), 'Anywhere', onInterface);
  const after = (word) => (rest.includes(word) ? rest[rest.indexOf(word) + 1] : undefined);
  if (after('proto') === 'udp') return null;
  const from = after('from') ?? 'any';
  const to = rest.includes('to') ? rest.slice(rest.indexOf('to') + 1).filter((w, i, all) => i < (all.includes('from') ? all.indexOf('from') : all.length)) : [];
  const port = ['port', 'app'].map((w) => (to.includes(w) ? to[to.indexOf(w) + 1] : undefined)).find(Boolean);
  const limited = onInterface || !EVERYWHERE.test(from) || (to.length > 0 && !EVERYWHERE.test(to[0]));
  return rule(words[action], port === undefined ? () => true : portTest(port), from, limited);
}

/** The rules somebody added, whether the firewall runs or not. Null when this is not that report. */
export function readAdded(lines) {
  if (!/^Added user rules/.test(lines[0] ?? '')) return null;
  return lines.slice(1).filter((l) => l !== '(None)').map(addedRule).filter(Boolean);
}

/**
 * Does a new connection to this port get in? { open, from } with open true, false or null (not known).
 * A rule that closes only for some sources does not decide for the others.
 */
export function portAnswer(rules, port, incoming) {
  let unread = false;
  for (const r of rules) {
    if (!r.covers) { unread = true; continue; }
    if (!r.covers(Number(port))) continue;
    if (r.opens) return { open: unread ? null : true, from: r.from };
    if (!r.limited) return { open: unread ? null : false };
  }
  return { open: unread ? null : incoming === 'allow' };
}
