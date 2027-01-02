/**
 * How many characters do the built-in functions of strings and patterns read while `work` runs? The same on every machine, and the
 * part that a count of calls misses: one `pattern.test(wholeText)` in a loop is one call, and reads the whole text each time.
 *
 *   countCharacters(work)    the characters; the functions are put back afterwards, also when it throws
 *
 * An upper bound: a search is charged up to where it found something, or to the end; a pattern tied to one place (`^`, sticky) for
 * what it took; a slice for no more than the 13 characters up to which V8 copies it. What a pattern reads twice by going back is not
 * seen: that shows in the time only.
 */
const COPIED = 13;
const length = (value) => (typeof value === 'string' ? value.length : 0);

export function countCharacters(work) {
  let read = 0;
  const undo = [];
  const wrap = (owner, name, cost) => {
    const own = Object.getOwnPropertyDescriptor(owner, name);
    undo.push(() => Object.defineProperty(owner, name, own));
    Object.defineProperty(owner, name, { ...own, value(...args) { const from = this.lastIndex; const got = Reflect.apply(own.value, this, args); read += cost(this, args, got, from); return got; } });
  };
  const text = String.prototype;
  const pattern = RegExp.prototype;
  const exec = pattern.exec;
  /** From where it began to the end of what it found. */
  const searched = (re, args, found, from = 0) => {
    const subject = String(args[0]);
    const begin = re.global || re.sticky ? from : 0;
    if (re.sticky) return 1 + (found ? re.lastIndex - begin : 0);
    if (re.source.startsWith('^') && !re.multiline && !re.source.includes('|')) return 1 + (found?.[0]?.length ?? 0);
    return (found ? (found.index ?? 0) + found[0].length : subject.length) - begin;
  };
  wrap(pattern, 'exec', searched);
  // Through exec, so that it is charged there: the same answer, and the same lastIndex.
  const test = Object.getOwnPropertyDescriptor(pattern, 'test');
  undo.push(() => Object.defineProperty(pattern, 'test', test));
  Object.defineProperty(pattern, 'test', { ...test, value(subject) { const from = this.lastIndex; const found = Reflect.apply(exec, this, [subject]); read += searched(this, [subject], found, from); return found !== null; } });
  for (const name of ['replace', 'replaceAll', 'match', 'search', 'split', 'toLowerCase', 'trim', 'lastIndexOf']) wrap(text, name, (subject, args, got) => subject.length + length(got));
  for (const name of ['slice', 'substring']) wrap(text, name, (subject, args, got) => Math.min(got.length, COPIED));
  wrap(text, 'indexOf', (subject, [, from = 0], at) => Math.max(0, (at < 0 ? subject.length : at) - from) + 1);
  wrap(text, 'includes', (subject, [sign]) => { const at = subject.indexOf(sign); return at < 0 ? 1 : 0; }); // charged in indexOf
  wrap(Array.prototype, 'join', (list, args, got) => got.length);
  try { work(); } finally { for (const back of undo.reverse()) back(); }
  return read;
}
