/**
 * Which format the record has, and how large it may grow. Pure. Node standard library only.
 *
 *   RECORD_FORMAT              what this version writes, and the highest that it reads
 *   fileOfFormat()             { path, bytes }: `format-<n>.json` at the root of the record
 *   formatIn(files)            { newer: n | null, written: boolean, problems }
 *   newerSentence(n), nearEnd(count)
 *
 * The record lives in the user's repository and is read by versions that nobody can update from here: a pipeline holds one commit of
 * Emberdoor, and a person's machine another. So a version that meets a higher number than its own reads nothing, says so and measures
 * nothing (exit 2). What it does not know in a record of its own format is damage (exit 1).
 *
 * RAISE THE NUMBER with every new kind of file, of step or of move, and with every change of delivery-step.v1: test/record-format.test.mjs fails until it is done. A file of the record is never changed, so each number is a file of
 * its own, added by the first version that writes it, and the highest one counts. Whoever may write to the branch can add a high one:
 * that stops the work and opens nothing.
 */
export const RECORD_FORMAT = 1;

/** With more files than this nothing is read. Nothing is ever pruned, and a new start of the record is not built. */
export const MAX_FILES = 50_000;
export const NEAR_END = 40_000;

const PLACE = /^format-([1-9]\d{0,5})\.json$/;
const bytesFor = (n) => Buffer.from(`{"format":${n}}\n`, 'utf8');
export const fileOfFormat = () => ({ path: `format-${RECORD_FORMAT}.json`, bytes: bytesFor(RECORD_FORMAT) });
export const isFormatFile = (path) => PLACE.test(path);

/** `files` is a Map of a path to { bytes }. What a higher number holds is not looked at: this version does not know its form. */
export function formatIn(files) {
  const found = [...files].filter(([path]) => isFormatFile(path)).map(([path, { bytes }]) => ({ path, bytes, n: Number(PLACE.exec(path)[1]) }));
  const highest = found.reduce((n, f) => Math.max(n, f.n), 0);
  if (highest > RECORD_FORMAT) return { newer: highest, written: false, problems: [] };
  return {
    newer: null, written: highest === RECORD_FORMAT,
    problems: found.filter((f) => !f.bytes.equals(bytesFor(f.n))).map(({ path }) => ({ path, message: 'it says another format than its name' })),
  };
}

export const newerSentence = (n) => `the record was written by a newer version of Emberdoor (format ${n}, and this one knows ${RECORD_FORMAT}), so nothing was read: update Emberdoor here, or the commit that the pipeline uses`;
export const nearEnd = (count) => (count >= NEAR_END ? `the record has ${count} files, and above ${MAX_FILES} nothing reads it any more. This version has no way to start a new one: ask for it before then` : null);
