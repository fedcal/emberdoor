import { ok, cnm, guard } from './result.mjs';
import { readLines } from './text.mjs';

/**
 * IPv4 / IPv6 address and CIDR arithmetic on BigInt, no dependencies.
 * Text forms follow RFC 5952 section 4 on output (lowercase, no leading zeros, the
 * longest run of two or more zero groups becomes "::", leftmost on a tie) and accept
 * any such input, including an embedded IPv4 tail (`::ffff:192.0.2.1`).
 * Deliberately rejected as could-not-measure: leading zeros in IPv4 octets (ambiguous
 * between decimal and octal), IPv6 zone identifiers, whitespace, and prefix lengths
 * out of range or with a sign.
 */

const V4_BITS = 32;
const V6_BITS = 128;

function parseV4(text) {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let n = 0n;
  for (const p of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255) return null;
    n = (n << 8n) | BigInt(p);
  }
  return n;
}

function parseV6(text) {
  if (text.includes('%') || !/^[0-9a-fA-F:.]+$/.test(text)) return null;
  let work = text;
  let tail = [];
  const dot = work.lastIndexOf(':');
  if (work.includes('.')) {
    const v4 = parseV4(work.slice(dot + 1));
    if (v4 === null) return null;
    tail = [Number(v4 >> 16n), Number(v4 & 0xffffn)];
    work = work.slice(0, dot + 1) + '0:0';
  }
  const halves = work.split('::');
  if (halves.length > 2) return null;
  const toGroups = (s) => (s === '' ? [] : s.split(':'));
  const head = toGroups(halves[0]);
  const rest = halves.length === 2 ? toGroups(halves[1]) : [];
  const all = [...head, ...rest];
  if (all.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null;
  let groups;
  if (halves.length === 2) {
    if (all.length > 7) return null;
    groups = [...head, ...Array(8 - all.length).fill('0'), ...rest];
  } else {
    if (all.length !== 8) return null;
    groups = head;
  }
  const nums = groups.map((g) => parseInt(g, 16));
  if (tail.length) { nums[6] = tail[0]; nums[7] = tail[1]; }
  return nums.reduce((acc, g) => (acc << 16n) | BigInt(g), 0n);
}

/** @returns {{ok:true,value:{version:4|6,bits:number,address:bigint}}|object} */
export function parseIp(text) {
  return guard(() => {
    if (typeof text !== 'string') return cnm('invalid-input', 'expected a string');
    const v6 = text.includes(':');
    const address = v6 ? parseV6(text) : parseV4(text);
    if (address === null) return cnm('bad-address', `not an IP address: ${JSON.stringify(text.slice(0, 64))}`);
    return ok({ version: v6 ? 6 : 4, bits: v6 ? V6_BITS : V4_BITS, address });
  });
}

function maskFor(bits, prefix) {
  const host = BigInt(bits - prefix);
  const all = (1n << BigInt(bits)) - 1n;
  return (all >> host) << host;
}

export function parseCidr(text) {
  return guard(() => {
    if (typeof text !== 'string') return cnm('invalid-input', 'expected a string');
    const slash = text.indexOf('/');
    const ipPart = slash === -1 ? text : text.slice(0, slash);
    const ip = parseIp(ipPart);
    if (!ip.ok) return ip;
    const { version, bits, address } = ip.value;
    let prefix = bits;
    if (slash !== -1) {
      const p = text.slice(slash + 1);
      if (!/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > bits) return cnm('bad-prefix', `invalid prefix length "${p}"`);
      prefix = Number(p);
    }
    const mask = maskFor(bits, prefix);
    const network = address & mask;
    const last = network | (((1n << BigInt(bits)) - 1n) ^ mask);
    return ok({ version, bits, prefix, address, network, last, hostBitsSet: (address & ~mask) !== 0n });
  });
}

export function formatIp(version, address) {
  if (version === 4) {
    return [24n, 16n, 8n, 0n].map((s) => String(Number((address >> s) & 0xffn))).join('.');
  }
  const groups = [];
  for (let i = 7; i >= 0; i -= 1) groups.push(Number((address >> BigInt(i * 16)) & 0xffffn));
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8;) {
    if (groups[i] !== 0) { i += 1; continue; }
    let j = i;
    while (j < 8 && groups[j] === 0) j += 1;
    if (j - i > bestLen) { bestStart = i; bestLen = j - i; }
    i = j;
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestLen < 2) return hex.join(':');
  return `${hex.slice(0, bestStart).join(':')}::${hex.slice(bestStart + bestLen).join(':')}`;
}

export function formatCidr(cidr) {
  return `${formatIp(cidr.version, cidr.network)}/${cidr.prefix}`;
}

/** Does `cidr` contain the IP (string) or the whole of another CIDR (string or parsed)? */
export function cidrContains(cidrText, otherText) {
  return guard(() => {
    const a = parseCidr(cidrText);
    if (!a.ok) return a;
    const b = parseCidr(otherText);
    if (!b.ok) return b;
    if (a.value.version !== b.value.version) return ok(false);
    const inside = b.value.network >= a.value.network && b.value.last <= a.value.last;
    return ok(inside);
  });
}

export function cidrOverlaps(aText, bText) {
  return guard(() => {
    const a = parseCidr(aText);
    if (!a.ok) return a;
    const b = parseCidr(bText);
    if (!b.ok) return b;
    if (a.value.version !== b.value.version) return ok(false);
    return ok(a.value.network <= b.value.last && b.value.network <= a.value.last);
  });
}

/** Number of addresses in the block, as a BigInt. */
export function cidrSize(text) {
  return guard(() => {
    const c = parseCidr(text);
    if (!c.ok) return c;
    return ok(c.value.last - c.value.network + 1n);
  });
}

/** One CIDR or address per line; `#` and `;` comments; all-or-nothing. */
export function parseCidrList(input) {
  return guard(() => {
    const lines = readLines(input);
    if (!lines.ok) return lines;
    const out = [];
    for (let i = 0; i < lines.value.length; i += 1) {
      const t = lines.value[i].replace(/[#;].*$/, '').trim();
      if (t === '') continue;
      const c = parseCidr(t);
      if (!c.ok) return { ...c, line: i + 1 };
      out.push(c.value);
    }
    return ok(out);
  });
}
