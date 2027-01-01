/** The versions of the app: three numbers, and `-beta.N` for what is tried first. Nothing else is accepted. */
const SHAPE = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-beta\.(0|[1-9]\d{0,5}))?$/;

export const isVersion = (text) => typeof text === 'string' && SHAPE.test(text);

/** A release counts as later than every beta of the same three numbers. */
const parts = (version) => SHAPE.exec(version).slice(1).map((n) => (n === undefined ? Number.MAX_SAFE_INTEGER : Number(n)));

export function compareVersions(a, b) {
  const [left, right] = [parts(a), parts(b)];
  const first = left.findIndex((n, i) => n !== right[i]);
  return first === -1 ? 0 : Math.sign(left[first] - right[first]);
}

/**
 * A version as a person reads it: the three numbers, and which preview it is when it is one. The whole number stays in the
 * files, in the package and in what looks for updates.
 */
export function spokenVersion(version) {
  const [, number, preview] = /^(\d+\.\d+\.\d+)(?:-beta\.(\d+))?$/.exec(version ?? '') ?? [];
  return number ? { number, preview: preview ?? null } : { number: version ?? '', preview: null };
}
