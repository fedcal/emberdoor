/**
 * The connections of this plugin, all of them. The socket is opened to an address that was checked, and the address
 * it really reached is checked again before one byte is written: a name that resolves to something else the second
 * time changes nothing. A redirect is a new request with every check again, and it must stay on the destination the
 * person named. No proxy is used, no cookie is kept, no compressed answer is accepted.
 */
import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import { isClear, isHere, NotSent } from './consent.mjs';

export const LIMITS = Object.freeze({ bytes: 20 * 1024 * 1024, ms: 30_000, redirects: 5 });

/**
 * IPv4 ranges no public server answers on (IANA IPv4 Special-Purpose Address Registry), multicast, the rest of the
 * old class E, and the address of the Azure host agent, which is public by number only.
 */
const V4 = [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4], ['168.63.129.16', 32]];
/** Inside 2000::/3, the only range given out for the public internet: protocol and documentation blocks, and 6to4, which wraps an IPv4 address. */
const V6 = [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]];
const refused = new net.BlockList();
V4.forEach(([a, n]) => refused.addSubnet(a, n, 'ipv4'));
V6.forEach(([a, n]) => refused.addSubnet(a, n, 'ipv6'));
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

/** Is this a public address? An IPv4 address written as IPv6 is not: it is outside 2000::/3. */
export function isPublic(address) {
  const kind = net.isIP(address);
  if (kind === 4) return !refused.check(address, 'ipv4');
  return kind === 6 && !address.includes('%') && global6.check(address, 'ipv6') && !refused.check(address, 'ipv6');
}

const portOf = (url) => Number(url.port || { 'http:': 80, 'https:': 443, 'redis:': 6379, 'rediss:': 6379 }[url.protocol]);
const bare = (host) => host.replace(/^\[|\]$/g, '');

/**
 * A connected socket to the host of `url`. `allowed(address)` decides on the address: for the fetcher isPublic, for
 * a destination a person named and confirmed, everything. A host with one refused address is refused whole.
 */
export async function connect(url, { allowed: may, signal }) {
  // Clear text goes to this machine alone, whatever a name resolves to.
  const allowed = (address) => may(address) && (!isClear(url) || isHere(address));
  const host = bare(url.hostname);
  let found;
  try { found = net.isIP(host) ? [{ address: host }] : await inTime(signal, dns.lookup(host, { all: true })); } catch (err) { signal.throwIfAborted(); throw new NotSent(`nothing was sent: ${host} was not found (${err.code})`); }
  signal.throwIfAborted();
  const bad = found.find((f) => !allowed(f.address));
  if (bad) throw new NotSent(`nothing was sent: ${host} is ${bad.address}, a private, local or reserved address`);
  const socket = net.connect({ host: found[0].address, port: portOf(url), signal });
  await opened(socket, 'connect', host);
  if (!allowed(socket.remoteAddress ?? '')) { socket.destroy(); throw new NotSent(`nothing was sent: the connection reached ${socket.remoteAddress}, a private, local or reserved address`); }
  if (!['https:', 'rediss:'].includes(url.protocol)) return socket;
  const secure = tls.connect({ socket, servername: net.isIP(host) ? undefined : host, host });
  signal.addEventListener('abort', () => secure.destroy(), { once: true });
  await opened(secure, 'secureConnect', host);
  return secure;
}

/** `work`, or the end of the time limit, whichever comes first: some waits (a name server, a changed protocol) end no other way. */
function inTime(signal, work) {
  return new Promise((done, fail) => {
    const stop = () => fail(signal.reason);
    if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true });
    work.then(done, fail).finally(() => signal.removeEventListener('abort', stop));
  });
}

function opened(socket, event, host) {
  return new Promise((done, fail) => {
    socket.once(event, () => { socket.off('error', refuse); done(); });
    const refuse = (err) => fail(new NotSent(`nothing was sent: no connection to ${host} (${err.code ?? err.name})`));
    socket.once('error', refuse);
  });
}

/** The body, or an error past `limit` bytes. */
function bodyOf(res, limit) {
  return new Promise((done, fail) => {
    const parts = [];
    let size = 0;
    const tooBig = () => { res.destroy(); fail(new NotSent(`the answer is larger than ${limit} bytes and was not kept`)); };
    if (Number(res.headers['content-length']) > limit) { tooBig(); return; }
    res.on('data', (d) => { size += d.length; if (size > limit) tooBig(); else parts.push(d); });
    res.on('end', () => (res.complete ? done(Buffer.concat(parts)) : fail(new NotSent('the answer was cut off'))));
    res.on('error', () => fail(new NotSent('the answer was cut off')));
  });
}

async function once(url, { method, headers, body, allowed, signal, bytes }) {
  const socket = await connect(url, { allowed, signal });
  try {
    const res = await new Promise((done, fail) => {
      const req = http.request({
        method, path: `${url.pathname}${url.search}`, createConnection: () => socket, setDefaultHeaders: false,
        headers: { host: url.host, 'user-agent': 'emberdoor-graph', 'accept-encoding': 'identity', connection: 'close', ...headers, ...(body === undefined ? {} : { 'content-length': Buffer.byteLength(body) }) },
      }, done);
      req.on('error', fail);
      req.on('upgrade', (_res, s) => { s.destroy(); fail(new NotSent('the server wants to go on in another protocol, and the connection was closed')); });
      req.end(body);
    });
    if (![undefined, 'identity'].includes(res.headers['content-encoding'])) { res.destroy(); throw new NotSent('the answer is compressed, which was not asked for, and was not read'); }
    // With neither, the end of the connection ends the answer, and a cut one looks whole.
    if (res.statusCode < 300 && res.statusCode !== 204 && res.headers['content-length'] === undefined && res.headers['transfer-encoding'] === undefined) { res.destroy(); throw new NotSent('the answer does not say how long it is, so a cut one could not be told from a whole one; nothing was kept'); }
    return { status: res.statusCode, headers: res.headers, body: await bodyOf(res, bytes) };
  } finally { socket.destroy(); }
}

/**
 * One request, and its redirects when `follow` is set. Throws NotSent when a check refuses it, and an error with
 * `sent: true` when the request left and no answer came: then nobody knows whether it was carried out.
 */
export async function request(address, { method = 'GET', headers = {}, body, follow = false, allowed, bytes = LIMITS.bytes, ms = LIMITS.ms }) {
  const signal = AbortSignal.timeout(ms);
  const first = new URL(address);
  let url = first;
  for (let hop = 0; ; hop += 1) {
    if (!['http:', 'https:'].includes(url.protocol)) throw new NotSent(`refused: ${url.protocol} is neither http nor https`);
    if (url.username || url.password) throw new NotSent('refused: the address holds a user name or a password');
    if (url.origin !== first.origin) throw new NotSent(`refused: ${first.origin} sends on to ${url.origin}, which is not the destination you turned on`);
    let res;
    try { res = await inTime(signal, once(url, { method, headers, body, allowed, signal, bytes })); } catch (err) {
      if (signal.aborted) throw Object.assign(new NotSent(`no answer within ${ms / 1000} seconds`), { sent: true });
      if (err instanceof NotSent) throw err;
      throw Object.assign(new NotSent(`the connection ended before an answer (${err.code ?? err.name})`), { sent: true });
    }
    if (!follow || ![301, 302, 303, 307, 308].includes(res.status) || !res.headers.location) return { ...res, url: url.href };
    if (hop === LIMITS.redirects) throw new NotSent(`refused: more than ${LIMITS.redirects} redirects`);
    try { url = new URL(res.headers.location, url); } catch { throw new NotSent('refused: a redirect to something that is no address'); }
  }
}
