/**
 * The database of one task on a PostgreSQL server, through `psql` of this machine. Node standard library only.
 *
 *   postgresData({ url, env }) -> {
 *     read(name)          { status: 'ok', exists, mark } | { status: 'could-not-measure', reason }     `mark` is the comment on the database
 *     create(name, mark)  { ok, reason }
 *     drop(name)          { ok, reason }      only when nobody is connected to it: nothing is cut off
 *   }
 *
 * The address holds a password, so it goes to psql in its environment and never on its command line, where every user of the machine
 * could read it. What psql writes on its error output is not repeated, for the same reason. `name` is small letters, digits and
 * underscores (lib/task-area.mjs), so it can stand between quotes as it is; `mark` goes in as a variable that psql quotes.
 */
import { spawnSync } from 'node:child_process';
import { plainFrom } from '../plain-variables.mjs';

export const SCHEMES = Object.freeze(['postgres:', 'postgresql:']);
const LIMIT_MS = 30_000;
/** What psql means by its exit codes. */
const EXITS = { 1: 'psql stopped', 2: 'the database server did not answer, or did not accept the sign-in', 3: 'the database server refused it' };

const variables = (url) => ({
  PGHOST: decodeURIComponent(url.hostname).replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: decodeURIComponent(url.pathname.slice(1)) || 'postgres', PGSSLMODE: url.searchParams.get('sslmode') ?? 'prefer', PGCONNECT_TIMEOUT: '10', PGAPPNAME: 'emberdoor-task-area',
});

export function postgresData({ url, env }) {
  const ask = (sql, mark = '') => {
    // From its input and not with `-c`: only there does psql put a variable in, quoted.
    const r = spawnSync('psql', ['--no-psqlrc', '--no-password', '--quiet', '--tuples-only', '--no-align', '--set', 'ON_ERROR_STOP=1', '--set', `mark=${mark}`, '--file', '-'], {
      env: { ...plainFrom(env), ...variables(url) }, input: `${sql}\n`, encoding: 'utf8', timeout: LIMIT_MS, killSignal: 'SIGKILL', windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    if (r.error) return { ok: false, reason: r.error.code === 'ENOENT' ? 'psql was not found on this machine: it comes with the client of PostgreSQL' : r.error.code === 'ETIMEDOUT' ? 'the database server did not answer in time' : `psql could not be run (${r.error.code})` };
    return r.status === 0 ? { ok: true, reason: null, out: r.stdout } : { ok: false, reason: EXITS[r.status] ?? `psql ended with ${r.status ?? r.signal}` };
  };
  return {
    read(name) {
      const r = ask(`SELECT 'found:' || coalesce(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = '${name}';`);
      if (!r.ok) return { status: 'could-not-measure', reason: r.reason };
      const line = r.out.split(/\r?\n/).find((l) => l.startsWith('found:'));
      return { status: 'ok', exists: line !== undefined, mark: line?.slice('found:'.length) || null };
    },
    create(name, mark) {
      const made = ask(`CREATE DATABASE "${name}" TEMPLATE template0;`);
      if (!made.ok) return made;
      const marked = ask(`COMMENT ON DATABASE "${name}" IS :'mark';`, mark);
      // One without the mark could never be removed by us.
      if (!marked.ok) ask(`DROP DATABASE "${name}";`);
      return marked;
    },
    drop: (name) => { const r = ask(`DROP DATABASE "${name}";`); return r.reason === EXITS[3] ? { ...r, reason: 'the database server refused it: somebody is still connected, or the account may not' } : r; },
  };
}
