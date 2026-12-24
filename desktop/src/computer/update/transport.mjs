/**
 * The only places the updater talks to. Addresses are built here from fixed beginnings and from a
 * version and a file name that were already checked; a manifest cannot name a server. `fetch` is given,
 * so that the app can use its own locked session and a test a local server.
 */
import { UpdateProblem } from '../../core/update/problem.mjs';

const LARGEST_MANIFEST = 64 * 1024;
const PATIENCE_MS = 60_000;
/** A list and its signature are small. A package has the time that a slow connection needs, 32 KiB a second, and ten minutes. */
const LONGEST_MS = 60_000;
const longestFor = (size) => 10 * 60_000 + (size / (32 * 1024)) * 1000;

/** True for an https address of one of these hosts, with no name or port of its own. */
export function allowHosts(hosts) {
  return (address) => {
    if (!URL.canParse(address)) return false;
    const url = new URL(address);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && hosts.includes(url.hostname);
  };
}

/** A whole manifest or signature as text, refused when it is larger than one could be. */
async function small(body, address) {
  const pieces = [];
  let size = 0;
  for await (const piece of body(address)) {
    size += piece.length;
    if (size > LARGEST_MANIFEST) throw new UpdateProblem('bad-manifest', 'too large');
    pieces.push(piece);
  }
  return Buffer.concat(pieces).toString('utf8');
}

export function createTransport({ fetch, feedBase, downloadBase, allow, patienceMs = PATIENCE_MS, longestMs = null }) {
  /**
   * A response from an allowed address; `signal` ends a connection that goes silent. Electron leaves
   * `response.url` empty after a redirect: there the session's own filter is what stops another host.
   */
  async function get(address, signal) {
    if (!allow(address)) throw new UpdateProblem('address');
    let response;
    try { response = await fetch(address, { signal, cache: 'no-store', credentials: 'omit' }); } catch (error) { throw error instanceof UpdateProblem ? error : new UpdateProblem('offline'); }
    if (response.url && !allow(response.url)) throw new UpdateProblem('address');
    if (response.status === 404) throw new UpdateProblem('unavailable');
    if (!response.ok) throw new UpdateProblem('server', String(response.status));
    return response;
  }

  /** The body piece by piece. Silence longer than the patience, a cut connection, or more than `longest` in all is an interruption. */
  async function* body(address, longest = LONGEST_MS) {
    const stop = new AbortController();
    let timer;
    const end = setTimeout(() => stop.abort(), longestMs ?? longest);
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), patienceMs); };
    try {
      wait();
      const response = await get(address, stop.signal);
      try {
        for await (const piece of response.body) { wait(); yield piece; }
      } catch { throw new UpdateProblem('interrupted'); }
    } finally {
      clearTimeout(timer);
      clearTimeout(end);
      stop.abort();
    }
  }

  return Object.freeze({
    async feed(channel) {
      const text = await small(body, `${feedBase}${channel}.json`);
      try { return { text, signature: await small(body, `${feedBase}${channel}.json.sig`) }; } catch (error) {
        // A manifest with no signature beside it is unsigned, whatever it says.
        throw error.reason === 'unavailable' ? new UpdateProblem('bad-signature') : error;
      }
    },
    open: (version, { name, size }) => body(`${downloadBase}desktop-v${version}/${name}`, longestFor(size)),
  });
}
