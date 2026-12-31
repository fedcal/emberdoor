/** The named columns of every record, in the order of `names`. The first record holds the column names. */
export function select(records, names) {
  const at = names.map((name) => {
    const i = records[0].indexOf(name);
    if (i < 0) throw new RangeError('no column ' + name);
    return i;
  });
  return records.map((r) => at.map((i) => r[i] ?? ''));
}
