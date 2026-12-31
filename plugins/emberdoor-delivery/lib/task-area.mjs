/**
 * What belongs to one task on this machine: a database and a folder, by the patterns of the delivery file (REQ-DELIV-029). Pure. Node standard
 * library only.
 *
 *   areaOf(tenant, item, env) -> { status: 'ok', mark, database: { name, variable, url } | null, folder } | { status: 'refused' | 'could-not-measure', reason }
 *
 * Only an address that stands under `tasks.throwaway` is one, because that is where a person says "this server may be written on and
 * emptied". An address that an environment uses too is refused whatever that part of the file says: the same variable, or the same server
 * under another variable that this shell holds. Both patterns need `{item}`: without it two tasks would share what they get.
 */
const NAME = /^[a-z0-9_]{1,63}$/;
const refused = (reason) => ({ status: 'refused', reason });
const cannot = (reason) => ({ status: 'could-not-measure', reason });

const addressOf = (text) => { try { return new URL(text); } catch { return null; } };
const serverOf = (url) => `${url.hostname.toLowerCase()}:${url.port}`;

/** The variable of an environment that leads to the same server, or null. */
function usedBy(tenant, variable, url, env) {
  const names = tenant.environments.flatMap((e) => (e.credentials ?? []).map((name) => ({ name, environment: e.id })));
  return names.find(({ name }) => {
    if (name === variable) return true;
    const other = env[name] ? addressOf(env[name]) : null;
    return Boolean(other?.hostname) && serverOf(other) === serverOf(url);
  }) ?? null;
}

function databaseOf(tenant, { databaseUrl: variable, database: pattern }, item, env) {
  if (!variable && !pattern) return { database: null };
  if (!variable || !pattern) return refused(`the delivery file says only one of tasks.throwaway.databaseUrl and tasks.throwaway.database: a task needs both, and an address that is not there is not marked as throwaway`);
  if (!pattern.includes('{item}')) return refused('tasks.throwaway.database has no {item}, so two tasks would use the same database');
  const name = pattern.replaceAll('{item}', item.toLowerCase().replace(/[^a-z0-9]/g, '_'));
  if (!NAME.test(name)) return refused('the name that tasks.throwaway.database gives for this item is not one that a database can have: small letters, digits and _, at most 63');
  if (!env[variable]) return cannot(`the variable ${variable}, which holds the address of the throwaway server, is not set in this shell`);
  const url = addressOf(env[variable]);
  if (!url?.hostname) return cannot(`what ${variable} holds is not the address of a database server`);
  const other = usedBy(tenant, variable, url, env);
  if (other) return refused(`${variable} leads to the server of the environment ${other.environment} (${other.name}): that is not a throwaway one`);
  return { database: { name, variable, url } };
}

export function areaOf(tenant, item, env) {
  const throwaway = tenant.tasks?.throwaway;
  if (!throwaway?.files && !throwaway?.databaseUrl && !throwaway?.database) return refused('the delivery file marks no server and no folder as throwaway: write them under tasks.throwaway');
  if (throwaway.files && !throwaway.files.includes('{item}')) return refused('tasks.throwaway.files has no {item}, so two tasks would use the same folder');
  const found = databaseOf(tenant, throwaway, item, env);
  if (found.status) return found;
  return { status: 'ok', mark: `emberdoor ${tenant.tenant} ${item}`, database: found.database, folder: throwaway.files?.replaceAll('{item}', item).replaceAll('\\', '/').replace(/\/+$/, '') ?? null };
}

/** The same address, with the database of the task: what the project's tests get in the place of the first. */
export function addressFor({ url, name }) {
  const own = new URL(url);
  own.pathname = `/${name}`;
  return own.href;
}
