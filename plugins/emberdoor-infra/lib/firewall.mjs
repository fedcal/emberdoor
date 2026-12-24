// Answers two questions from the rows lib/ufw-rows.mjs read, and from nothing else: who can reach a
// port, and is what no rule names closed. IPv4 and IPv6 are answered apart. The first rule that
// matches decides (ufw(8)). A row that was not understood leaves the port without an answer when it comes
// before the deciding one, and what is closed without one wherever it is.
// A rule limited to an interface, a source or an address never answers for everybody.
import { LAST_PORT, addedRow, statusRow } from './ufw-rows.mjs';

const LOOPBACK = /^(127(\.\d{1,3}){3}|::1)(\/\d{1,3})?$/;
const FAMILIES = ['v4', 'v6'];

export function readStatus(lines) {
  const state = /^Status: (active|inactive)$/.exec(lines[0] ?? '')?.[1];
  if (!state) return null;
  if (state === 'inactive') return { active: false };
  const incoming = lines.map((l) => /^Default: (allow|deny|reject) \(incoming\)/.exec(l)?.[1]).find(Boolean);
  if (!incoming) return null;
  const start = lines.findIndex((l) => /^--\s+-+\s+-+$/.test(l));
  // Without the table, a line that holds a rule was never read.
  if (start < 0 && lines.some((l) => /\b(ALLOW|DENY|REJECT|LIMIT)\b/.test(l))) return null;
  return { active: true, incoming, rows: start < 0 ? [] : lines.slice(start + 1).map(statusRow) };
}

/** The rules somebody added, whether the firewall runs or not. Null when this is not that report. */
export function readAdded(lines) {
  if (!/^Added user rules/.test(lines[0] ?? '')) return null;
  return lines.slice(1).filter((l) => l !== '(None)').map(addedRow);
}

const opens = (r) => r.action === 'allow' || r.action === 'limit';
/** Can this rule decide about a new connection of this family from another machine? */
const fromOutside = (r, family) => r.direction === 'in' && r.families.includes(family) && r.iface !== 'lo'
  && !LOOPBACK.test(r.source ?? '') && !LOOPBACK.test(r.dest ?? '');
const limitsOf = (r) => [r.iface && `on ${r.iface}`, r.source && `from ${r.source}`, r.dest && `to ${r.dest}`].filter(Boolean).join(' ');

/**
 * Does a new TCP connection to this port get in, wherever it comes from? { open, only, except }: open
 * is true, false or null (not known); `only` holds the limits of the rules that let in some, `except`
 * those of the rules that turn some away. With either of them the answer is null.
 */
export function portAnswer(rows, port, incoming, family) {
  const only = [];
  const except = [];
  const answer = (open) => {
    const plain = open ? !except.length : !only.length;
    return { open: plain ? open : null, only, except };
  };
  for (const r of rows) {
    // A row that was not understood may be the one that decides; after the deciding row it cannot.
    if (!r) return { open: null, only, except };
    if (!fromOutside(r, family) || !r.protos.includes('tcp') || !r.ports.some(([from, to]) => port >= from && port <= to)) continue;
    const limits = limitsOf(r);
    if (limits) (opens(r) ? only : except).push(limits);
    else return answer(opens(r));
  }
  return answer(incoming === 'allow');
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

/**
 * What the rules leave open to the outside: { open } when rules for everybody hold every port, in one
 * piece or several; { unread } when a row was not understood; { limited } the limits of rules that
 * would hold every port if those limits let everybody through. Only all three empty means closed.
 */
export function openness(rows) {
  const understood = rows.filter(Boolean);
  const limited = new Set();
  let open = false;
  for (const family of FAMILIES) {
    for (const proto of ['tcp', 'udp']) {
      const mine = understood.filter((r) => fromOutside(r, family) && r.protos.includes(proto));
      const everybody = [];
      for (const r of mine) {
        if (limitsOf(r)) continue;
        if (opens(r)) everybody.push(...r.ports);
        else if (holdAll(r.ports)) break; // nothing after it is ever reached
      }
      const opening = mine.filter(opens);
      if (holdAll(everybody)) open = true;
      else if (holdAll(opening.flatMap((r) => r.ports))) opening.filter(limitsOf).forEach((r) => limited.add(limitsOf(r)));
    }
  }
  return { open, unread: understood.length !== rows.length, limited: [...limited] };
}
