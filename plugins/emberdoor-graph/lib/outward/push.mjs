/**
 * `push neo4j` and `push falkordb`: the whole graph to a database a person named.
 *
 *  - Neo4j: the Query API, POST /db/<database>/query/v2. It answers 202 also when a statement failed, so the body
 *    decides (https://neo4j.com/docs/query-api/current/query/, read 2026-12-31).
 *  - FalkorDB: GRAPH.QUERY over the Redis protocol (https://docs.falkordb.com/commands/graph.query.html, read
 *    2026-12-31).
 *
 * Every statement is a MERGE, so running a push again is safe. A batch whose answer never came may or may not be in
 * the database, and the message says so. Nothing is retried here. The credential is read from the variables the
 * setting names, after the capability is on, and is never printed or written.
 */
import { authorise, destination, NotSent, setting } from './consent.mjs';
import { connect, LIMITS, request } from './net.mjs';
import { currentGraph } from '../current.mjs';
import { literal, projectName, statements } from '../notes.mjs';

const NAME = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/;
const secret = (conf, key, env) => {
  const name = conf[key];
  if (name === undefined) return null;
  if (typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new NotSent(`"${key}" must be the name of an environment variable, not the value`);
  if (!env[name]) throw new NotSent(`nothing was sent: the variable ${name}, named in "${key}", is not set`);
  return env[name];
};
/** A password in clear text goes to this machine alone. */
const noClearText = (url, credential) => {
  if (credential && ['http:', 'redis:'].includes(url.protocol) && !/^(?:localhost|127(?:\.\d+){3}|\[::1\])$/.test(url.hostname)) throw new NotSent(`nothing was sent: ${url.protocol}// would carry the password in clear text to ${url.host}`);
};

async function neo4j(url, conf, { user, password }, list, done) {
  const database = conf.database ?? 'neo4j';
  if (!NAME.test(database)) throw new NotSent('"database" is not a database name');
  const headers = { 'content-type': 'application/json', accept: 'application/json', ...(password ? { authorization: `Basic ${Buffer.from(`${user ?? 'neo4j'}:${password}`).toString('base64')}` } : {}) };
  for (const s of list) {
    const res = await request(new URL(`/db/${database}/query/v2`, url), { method: 'POST', headers, body: JSON.stringify({ statement: `UNWIND $rows AS r ${s.query}`, parameters: { rows: s.rows } }), allowed: () => true });
    let body = null;
    try { body = JSON.parse(res.body.toString('utf8')); } catch { /* not the Query API */ }
    if (![200, 202].includes(res.status) || body?.data === undefined || (body.errors?.length ?? 0) > 0) throw new NotSent(`the database refused a batch (status ${res.status}${typeof body?.errors?.[0]?.code === 'string' ? `, ${body.errors[0].code}` : ''})`);
    done(s);
  }
}

/** One command as the Redis protocol writes it, and the first line of its answer once the whole of it arrived. */
const command = (...parts) => Buffer.concat([Buffer.from(`*${parts.length}\r\n`), ...parts.flatMap((p) => [Buffer.from(`$${Buffer.byteLength(p)}\r\n`), Buffer.from(p), Buffer.from('\r\n')])]);
/** Where the value that starts at `at` ends, or -1 while it is not complete. */
export function endOfReply(buf, at = 0) {
  const line = buf.indexOf('\r\n', at);
  if (line < 0) return -1;
  const kind = String.fromCharCode(buf[at]);
  const n = Number(buf.toString('latin1', at + 1, line));
  if (kind === '$' || kind === '=' || kind === '!') { const end = n < 0 ? line + 2 : line + 4 + n; return end <= buf.length ? end : -1; }
  if (!'*%~>'.includes(kind)) return line + 2;
  let end = line + 2;
  for (let i = 0; i < n * (kind === '%' ? 2 : 1); i += 1) { end = endOfReply(buf, end); if (end < 0) return -1; }
  return end;
}

function exchange(socket, bytes, signal) {
  return new Promise((done, fail) => {
    let got = Buffer.alloc(0);
    const stop = (err) => { socket.off('data', data); socket.off('error', lost); socket.off('close', lost); signal.removeEventListener('abort', lost); if (err) fail(err); else done(got); };
    const lost = () => stop(Object.assign(new NotSent('the connection ended before an answer'), { sent: true }));
    const data = (d) => {
      got = Buffer.concat([got, d]);
      if (got.length > LIMITS.bytes) { stop(new NotSent('the answer is too large')); return; }
      if (endOfReply(got) >= 0) stop();
    };
    socket.on('data', data); socket.once('error', lost); socket.once('close', lost); signal.addEventListener('abort', lost, { once: true });
    socket.write(bytes);
  });
}

async function falkordb(url, conf, { user, password }, list, done) {
  const signal = AbortSignal.timeout(LIMITS.ms * 4);
  const socket = await connect(url, { allowed: () => true, signal });
  const say = async (what, ...parts) => { const a = await exchange(socket, command(...parts), signal); if (a[0] === 45 /* - */ || a[0] === 33) throw new NotSent(`the database refused ${what}`); };
  try {
    if (password) await say('the sign-in', 'AUTH', ...(user ? [user] : []), password);
    for (const s of list) { await say('a batch', 'GRAPH.QUERY', conf.graph ?? 'emberdoor', `UNWIND ${literal(s.rows)} AS r ${s.query}`); done(s); }
  } finally { socket.destroy(); }
}

const PUSH = { neo4j: [neo4j, ['https:', 'http:']], falkordb: [falkordb, ['rediss:', 'redis:']] };

export async function push(root, [id], options, { out, seam }) {
  if (!Object.hasOwn(PUSH, id)) throw new NotSent('push goes to neo4j or falkordb');
  const conf = setting(root, id, seam);
  const [send, schemes] = PUSH[id];
  const url = destination(conf.to, schemes);
  const project = projectName(String(conf.project ?? 'project'));
  if (conf.graph !== undefined && !NAME.test(conf.graph)) throw new NotSent('"graph" is not a graph name');
  const env = seam.env ?? process.env;
  const who = { user: secret(conf, 'userEnv', env), password: secret(conf, 'passwordEnv', env) };
  noClearText(url, who.password);
  const graph = currentGraph(root);
  const list = statements(graph, project);
  await authorise({ root, id, to: `${url.protocol}//${url.host}`, sends: `${graph.nodes.length} nodes and ${graph.edges.length} edges of project ${project}: paths, headings, package names, evidence`, details: [who.password ? `signs in with the value of ${conf.passwordEnv}, which is not shown` : 'signs in with no credential'], out, seam });
  let batches = 0;
  try { await send(url, conf, who, list, () => { batches += 1; }); } catch (err) {
    if (!(err instanceof NotSent)) throw err;
    throw new NotSent(`${err.message}. ${batches} of ${list.length} batches are in the database${err.sent ? ', and the next one may be' : ''}; it is safe to push again`);
  }
  out(`pushed ${graph.nodes.length} nodes and ${graph.edges.length} edges to ${url.host}. What an earlier push left and the project no longer has is still there`);
  return 0;
}
