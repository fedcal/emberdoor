/**
 * The automation rules of a Jira Cloud site: whether each one is there and switched on. Node standard library only. It only reads.
 *
 *   create({ tenant, client }) -> { readRules() -> { status: 'ok', rules: [{ name, enabled, covers }] } | { status, reason } }
 *   `covers`: the rule holds for the project of the delivery file, alone or with the whole site
 *
 * Calls (https://developer.atlassian.com/cloud/automation/swagger.v3.json, read 2026-12-31): the summaries of the rules, in pages, and the project
 * for its number. Atlassian lets only an administrator of Jira read the rules, and gives the address with the id of the site in it. So for a
 * read-only account the answer is "not measured", and a person says what they saw. What a rule does is not read: Atlassian does not document
 * the form of its parts.
 */
import { say } from '../messages.mjs';
import { baseFor, headers, isCredential } from './jira-tracker.mjs';

export { baseFor, headers, isCredential };
export const READ_ONLY = true;
const platform = 'Jira';
const PAGES = 10;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const unusable = (code, values) => ({ status: 'could-not-measure', reason: say(code, { platform, ...values }) });
const NEXT = /^\?[A-Za-z0-9_.~%=&+-]{1,2000}$/;

/** The kinds of project whose rules can hold for all of them (https://developer.atlassian.com/cloud/automation/resources/how-to-get-rule-scope-ARIs/, read 2026-12-31). */
const KINDS = { software: 'jira-software', business: 'jira-core', service_desk: 'jira-servicedesk', product_discovery: 'jira-product-discovery', customer_service: 'jira-customer-service' };

export function create({ tenant, client }) {
  const { pathname } = new URL(tenant.tracker.site);
  const cloud = /^\/ex\/jira\/([0-9a-f-]{36})\/?$/.exec(pathname)?.[1] ?? null;

  /** The names that a scope can have when the rule holds for this project. */
  async function scopes() {
    const r = await client.request('automation.read', `/ex/jira/${cloud}/rest/api/3/project/${encodeURIComponent(tenant.tracker.project)}`);
    if (r.status !== 'ok') return r.status === 'not-found' ? unusable('project-not-found') : r;
    if (!isObject(r.data) || !/^\d{1,18}$/.test(r.data.id ?? '') || r.data.key !== tenant.tracker.project) return unusable('answer-shape');
    const kind = Object.hasOwn(KINDS, r.data.projectTypeKey ?? '') ? [`ari:cloud:${KINDS[r.data.projectTypeKey]}::site/${cloud}`] : [];
    return { status: 'ok', names: [`ari:cloud:jira:${cloud}:project/${r.data.id}`, `ari:cloud:jira::site/${cloud}`, ...kind] };
  }

  return {
    async readRules() {
      if (!cloud) return unusable('site-without-cloud-id', { address: 'https://api.atlassian.com/ex/jira/<cloud id>' });
      const rules = [];
      let query = '?limit=100';
      for (let page = 0; page < PAGES; page += 1) {
        const r = await client.request('automation.read', `/automation/public/jira/${cloud}/rest/v1/rule/summary${query}`);
        if (r.status !== 'ok') return r.status === 'not-found' || r.reason?.code === 'read-forbidden' ? unusable('rules-need-admin') : r;
        if (!isObject(r.data) || !Array.isArray(r.data.data) || !isObject(r.data.links)) return unusable('answer-shape');
        if (!r.data.data.every((x) => isObject(x) && typeof x.name === 'string' && ['ENABLED', 'DISABLED'].includes(x.state) && Array.isArray(x.ruleScopeARIs))) return unusable('answer-shape');
        rules.push(...r.data.data);
        const { next } = r.data.links;
        if (next === null) {
          const here = await scopes();
          return here.status === 'ok' ? { status: 'ok', rules: rules.map((x) => ({ name: x.name, enabled: x.state === 'ENABLED', covers: x.ruleScopeARIs.some((s) => here.names.includes(s)) })) } : here;
        }
        if (typeof next !== 'string' || !NEXT.test(next)) return unusable('answer-shape');
        query = next;
      }
      return unusable('rules-not-whole');
    },
  };
}
