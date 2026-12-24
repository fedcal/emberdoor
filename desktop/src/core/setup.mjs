/**
 * What the project's configuration already has for a platform that has a guide: the fields that are written and those
 * that are not, by their dotted name. It holds the place and the name of a credential, as the configuration does, and
 * never a value. Written here is not connected: connection.mjs says that.
 */
import { valueAt } from './at.mjs';
import { PLATFORMS } from './platforms.mjs';

const hostIn = (address) => (URL.canParse(address) ? new URL(address).hostname : '');

/** Null when the configuration has no place for this platform, or names another one in it. */
export function setupOf(guide, config, platforms = PLATFORMS) {
  const platform = platforms.find(({ id, guides = {} }) => id === guide || Object.hasOwn(guides, guide));
  if (!config || !platform) return null;
  const fields = platform.fields.map(({ id }) => `tools.${platform.id}.${id}`);
  // An address on the site of another guide belongs to that one. An address the app does not know could be of either.
  const others = Object.entries(platform.guides ?? {}).filter(([id]) => id !== guide).map(([, host]) => host);
  if (others.length > 0 && fields.some((field) => others.includes(hostIn(valueAt(config, field))))) return null;
  const credential = `tools.${platform.id}.credential`;
  const { store, name } = valueAt(config, credential);
  const isWritten = (field) => valueAt(config, field) !== '';
  return {
    written: fields.filter(isWritten).map((field) => ({ field, value: valueAt(config, field) })),
    missing: [...fields.filter((field) => !isWritten(field)), ...(store === '' ? [`${credential}.store`] : [])],
    credential: store === '' ? null : { field: credential, store, name },
  };
}
