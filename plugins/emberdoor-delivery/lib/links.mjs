/**
 * From a reference in the record to a page of the platform that holds it. The record keeps only the
 * reference (run/123), so it holds no address; the templates are in data/platforms.json.
 */
import { loadPlatforms } from './data.mjs';

export function linkFor(tenant, ref) {
  const slash = String(ref).indexOf('/');
  const kind = ref.slice(0, slash);
  const id = ref.slice(slash + 1);
  const p = loadPlatforms();
  const fill = (template, more) => Object.entries({ id, ...more })
    .reduce((s, [k, v]) => s.split(`{${k}}`).join(k === 'site' ? v : v.split('/').map(encodeURIComponent).join('/')), template);
  const ofTracker = kind === 'item' ? p.trackerLinks[tenant.tracker?.provider]?.item : null;
  if (ofTracker && tenant.tracker.site) return fill(ofTracker, { site: tenant.tracker.site.replace(/\/+$/, '') });
  // An item lives in the forge only when the tracker is the forge itself.
  if (kind === 'item' && tenant.tracker?.provider !== tenant.forge?.provider) return null;
  const template = p.forge[tenant.forge?.provider]?.links?.[kind];
  return template && tenant.forge.repository ? fill(template, { repository: tenant.forge.repository }) : null;
}
