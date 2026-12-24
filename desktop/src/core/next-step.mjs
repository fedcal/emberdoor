/**
 * What to connect next in the open project, `{ kind, guide, field }`, or null while there is nothing to say. It comes
 * only from what is written in the project's file and from checks that were made: never from what is probable.
 *
 *   unsaved    the form has changes that are not in the file
 *   write      there is no delivery file yet
 *   name       the file names no platform
 *   complete   a platform is named and a field of it is empty: `field` is the first one, `missing` are all
 *   check      a platform has its fields, and its check was not made on this computer
 *   again      the same, and the last check did not pass
 *   see        nothing of the above
 */
import { valueAt } from './at.mjs';
import { checkOf, connectionOf } from './connection.mjs';
import { NEEDS } from './delivery-fields.mjs';
import { writtenFor } from './delivery-form.mjs';

const step = (kind, more = {}) => ({ kind, guide: null, field: null, missing: [], ...more });

export function nextStep(known) {
  const { delivery, form, guides, unsaved } = known;
  if (!delivery || !form) return null;
  if (unsaved) return step('unsaved');
  if (delivery.state === 'absent') return step('write');
  if (delivery.state !== 'found' || !form.draft || !guides?.guides) return null;
  if (Object.keys(NEEDS).every((group) => valueAt(form.draft, `${group}.provider`) === '')) return step('name');
  const named = guides.guides.map((guide) => ({ guide, setup: writtenFor(guide.id, form.draft) })).filter(({ setup }) => setup);
  const incomplete = named.find(({ setup }) => setup.missing.length > 0);
  if (incomplete) return step('complete', { guide: incomplete.guide, field: incomplete.setup.missing[0], missing: incomplete.setup.missing });
  const open = named.find(({ guide }) => checkOf(guide) && connectionOf(guide.id, known).state !== 'connected');
  if (open) return step(connectionOf(open.guide.id, known).state === 'not-connected' ? 'again' : 'check', { guide: open.guide });
  return step('see');
}
