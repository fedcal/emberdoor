// The part of TOML that REUSE.toml uses: `[[annotations]]` tables whose values are strings or lists
// of strings. Anything it does not understand is an error, never a guess.
const STRING = /^(?:"((?:[^"\\\n]|\\.)*)"|'([^'\n]*)')/;
const ESCAPES = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\' };

export function parseReuseToml(text) {
  const tables = [];
  let current = null;
  let rest = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const skip = () => { rest = rest.replace(/^(?:\s|#[^\n]*)+/, ''); };
  const fail = () => { throw new Error(`cannot read near: ${rest.slice(0, 40).split('\n')[0]}`); };
  const take = (re) => {
    const m = re.exec(rest);
    if (m) rest = rest.slice(m[0].length);
    return m;
  };
  const string = () => {
    if (rest.startsWith('"""') || rest.startsWith("'''")) fail();
    const m = take(STRING) ?? fail();
    return m[2] ?? m[1].replace(/\\(.)/g, (all, c) => ESCAPES[c] ?? fail());
  };
  const value = () => {
    if (rest[0] === '"' || rest[0] === "'") return string();
    if (take(/^\[/)) {
      const list = [];
      for (skip(); !take(/^\]/); skip()) {
        list.push(string());
        skip();
        if (!take(/^,/) && rest[0] !== ']') fail();
      }
      return list;
    }
    return (take(/^(?:true|false|-?\d[\d_.:TZ+-]*)/) ?? fail())[0];
  };
  for (skip(); rest; skip()) {
    const table = take(/^\[\[\s*([\w.-]+)\s*\]\]|^\[\s*([\w.-]+)\s*\]/);
    if (table) {
      current = table[1] === 'annotations' ? {} : null;
      if (current) tables.push(current);
      else if (table[1] === undefined && table[2] === undefined) fail();
      continue;
    }
    const key = take(/^(?:([\w-]+)|"([^"\n]+)")[ \t]*=[ \t]*/) ?? fail();
    const v = value();
    if (current) current[key[1] ?? key[2]] = v;
  }
  return tables;
}
