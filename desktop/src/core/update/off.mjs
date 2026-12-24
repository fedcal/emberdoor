/** Why this installation does not update itself, or null. The organisation's word comes first. */
export function offReason({ organisation, packaged, store, release, keys }) {
  if (organisation) return 'organisation';
  if (!packaged) return 'development';
  if (store) return 'store';
  if (!release) return 'unsigned-build';
  return keys.length === 0 ? 'no-key' : null;
}
