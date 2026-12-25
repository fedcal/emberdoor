/** What the reference index reads from a page's frontmatter: { title, description, reviewed, order }. */
export function pageFacts(text, file) {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/);
  if (!m) throw new Error(`${file}: no frontmatter`);
  const get = (k) => {
    const v = m[1].match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.trim();
    if (v === undefined) return undefined;
    return v.startsWith('"') ? JSON.parse(v) : v.replace(/^'|'$/g, '');
  };
  // One space, then anything: `[ ]+.*` can split a run of spaces in many ways, and the time to fail is
  // then exponential in the number of lines.
  const order = m[1].match(/^sidebar:\n(?: .*\n)*? +order:\s*(\d+)/m)?.[1];
  return { title: get('title'), description: get('description'), reviewed: get('last_reviewed'), order: order === undefined ? 999 : Number(order) };
}
