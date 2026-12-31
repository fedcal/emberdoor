/**
 * `push neo4j` and `push falkordb`: the whole graph to a database a person named.
 *
 *  - Neo4j: the Query API, POST /db/<database>/query/v2. It answers 202 also when a statement failed, so the body
 *    decides (https://neo4j.com/docs/query-api/current/query/, read 2026-12-31).
 *  - FalkorDB: GRAPH.QUERY over the Redis protocol (https://docs.falkordb.com/commands/graph.query.html, read
 *    2026-12-31).
 *
 * Every statement is a MERGE, so running a push again is safe. A batch whose answer never came may or may not be in
 * the database, and the message says so. The titles of records stay here unless the person writes --titles. Nothing is retried here. The credential is read from the variables the
 * setting names, after the person said yes, and is never printed or written.
 */
import { authorise, credential, destination, NotSent, setting } from './consent.mjs';
import { connect, LIMITS, request } from './net.mjs';
import { currentGraph } from '../current.mjs';
import { literal, projectName, statements, untitled } from '../notes.mjs';

const NAME = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/;
const MAX_NESTING = 64;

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
export function endOfReply(buf, at = 0, depth = 0) {
  if (depth > MAX_NESTING) throw new NotSent('the answer is nested too deeply');
  const line = buf.indexOf('\r\n', at);
  if (line < 0) return -1;
  const kind = String.fromCharCode(buf[at]);
  const n = Number(buf.toString('latin1', at + 1, line));
  if (kind === '$' || kind === '=' || kind === '!') { const end = n < 0 ? line + 2 : line + 4 + n; return end <= buf.length ? end : -1; }
  if (!'*%~>'.includes(kind)) return line + 2;
  let end = line + 2;
  for (let i = 0; i < n * (kind === '%' ? 2 : 1); i += 1) { end = endOfReply(buf, end, depth + 1); if (end < 0) return -1; }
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
      try { if (endOfReply(got) >= 0) stop(); } catch (err) { stop(err); }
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

/** The headings of a schema page below its title: one a table (lib/outward/programs.mjs). */
const SCHEMA = /(?:^|\/)sources\/database-[^/]*\.md$/;
const PUSH = { neo4j: [neo4j, ['https:', 'http:']], falkordb: [falkordb, ['rediss:', 'redis:']] };

export async function push(root, [id], { titles }, { out, seam }) {
  if (!Object.hasOwn(PUSH, id)) throw new NotSent('push goes to neo4j or falkordb');
  const conf = setting(root, id, seam);
  const [send, schemes] = PUSH[id];
  const url = destination(conf.to, schemes);
  if (typeof conf.project !== 'string') throw new NotSent('"project" must name this project in the database: without it two projects there would become one');
  const project = projectName(conf.project);
  if (conf.graph !== undefined && !NAME.test(conf.graph)) throw new NotSent('"graph" is not a graph name');
  const [user, password] = [credential(conf, 'userEnv'), credential(conf, 'passwordEnv')];
  const { graph, ...of } = untitled(currentGraph(root), titles);
  const records = 'facts, runbooks, decisions and requirements';
  const list = statements(graph, project);
  const addresses = graph.nodes.filter((n) => n.sourceUrl).length;
  const tables = graph.nodes.filter((n) => n.kind === 'heading' && n.line > 1 && SCHEMA.test(n.path)).length;
  await authorise({
    root, id, to: `${url.protocol}//${url.host}`, out, seam,
    sends: `${graph.nodes.length} nodes and ${graph.edges.length} edges of project ${project}: paths, headings, package names, evidence, ids of ${of.records} ${records}, ${titles ? `${of.titles} title(s) of ${records}, ` : ''}${addresses} web address(es), ${tables} table name(s)`,
    details: [
      titles ? 'a title can hold the name of a person: without --titles they stay here'
        : `left out: ${of.titles} title(s) of ${records}, and the ${of.headings} heading(s) of their files; --titles sends them. A push made before with --titles may have left them there`,
      'a file name is sent also when it repeats a title',
      password.name ? `signs in with the value of ${password.name}, which is not shown` : 'signs in with no credential',
      `to read it first: emberdoor graph cypher --name ${project}${titles ? ' --titles' : ''}`,
      `to delete it there later: MATCH (n:Emberdoor {project: '${project}'}) DETACH DELETE n (its backups and logs keep what they have)`,
    ],
  });
  const env = seam.env ?? process.env;
  const who = { user: user.read(env), password: password.read(env) };
  let batches = 0;
  try { await send(url, conf, who, list, () => { batches += 1; }); } catch (err) {
    if (!(err instanceof NotSent)) throw err;
    throw new NotSent(`${err.message}. ${batches} of ${list.length} batches are in the database${err.sent ? ', and the next one may be' : ''}; it is safe to push again`);
  }
  out(`pushed ${graph.nodes.length} nodes and ${graph.edges.length} edges to ${url.host}. What an earlier push left and the project no longer has is still there`);
  return 0;
}
