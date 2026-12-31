/**
 * From a reference in the record to a page of the platform that holds it. The record keeps only the
 * reference (run/123), so it holds no address; the templates are in data/platforms.json.
 */
import { loadPlatforms } from './data.mjs';

const fill = (template, values) => Object.entries(values)
  .reduce((s, [k, v]) => s.split(`{${k}}`).join(k === 'site' ? v : v.split('/').map(encodeURIComponent).join('/')), template);
/** A page of the code platform. The templates are for its public site: for a server of the user no page is known. */
function forgePage({ forge }, kind, id = '') {
  const template = loadPlatforms().forge[forge?.provider]?.links?.[kind];
  if (!template || !forge.repository) return null;
  if (forge.site && new URL(forge.site).hostname !== new URL(template).hostname) return null;
  return fill(template, { id, repository: forge.repository });
}
/** The list of the runs of the pipeline, or null. */
export const runsOf = (tenant) => forgePage(tenant, 'runs');

export function linkFor(tenant, ref) {
  const slash = String(ref).indexOf('/');
  const kind = ref.slice(0, slash);
  const id = ref.slice(slash + 1);
  // A browser follows `..` in an address, so such a reference would open the page of another repository.
  if (id.split('/').some((part) => ['', '.', '..'].includes(part))) return null;
  const ofTracker = kind === 'item' ? loadPlatforms().trackerLinks[tenant.tracker?.provider]?.item : null;
  if (ofTracker && tenant.tracker.site) return fill(ofTracker, { id, site: tenant.tracker.site.replace(/\/+$/, '') });
  // An item lives in the forge only when the tracker is the forge itself.
  if (kind === 'item' && tenant.tracker?.provider !== tenant.forge?.provider) return null;
  return forgePage(tenant, kind, id);
}
