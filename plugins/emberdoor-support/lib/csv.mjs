// A small CSV reader (quotes, doubled quotes, line breaks inside quotes). "," or ";" from the header.
export function parseCsv(text) {
  const src = text.replace(/^\uFEFF/, '');
  const head = src.split(/\r?\n|\r/, 1)[0];
  const sep = !head.includes(',') && head.includes(';') ? ';' : ',';
  const table = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      table.push([...row, cell]); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) return { error: 'a quote is never closed' };
  if (cell !== '' || row.length) table.push([...row, cell]);
  const [header, ...body] = table.filter((r) => r.some((x) => x.trim() !== ''));
  if (!header) return { error: 'the file is empty' };
  const names = header.map((h) => h.trim());
  if (new Set(names).size !== names.length) return { error: 'two columns have the same name' };
  const bad = body.findIndex((r) => r.length !== names.length);
  if (bad >= 0) return { error: `data row ${bad + 1} has ${body[bad].length} cells, the header has ${names.length}` };
  return { header: names, rows: body.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i].trim()]))) };
}
