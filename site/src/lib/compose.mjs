// Layout of a page made from the HTML that its Markdown gives, when the site is built. Writers keep plain
// Markdown: a section of the home page becomes a sheet, a table of links becomes cards.
// Pure functions on strings, no dependency.

const H2 = /(?=<div class="sl-heading-wrapper level-h2">)/;

/** Each second-level heading with what follows it, in a <section>. What comes before the first one stays as it is. */
export function sections(html) {
  const [before, ...rest] = html.split(H2);
  return before + rest.map((part) => `<section class="section">${part}</section>`).join('');
}

const cells = (row) => [...row.matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/g)].map((m) => m[2].trim());

/** A table whose rows all start with a link, as a list of cards. Any other table is returned untouched. */
export function tableToCards(table) {
  const [head, ...rows] = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => cells(m[1]));
  const even = head && rows.every((r) => r.length === head.length);
  if (!even || rows.length === 0 || head.length < 2 || !rows.every((r) => /^<a\s[^>]*>[\s\S]*<\/a>$/.test(r[0]))) return table;
  const facts = (r) =>
    head.length > 2
      ? `<dl class="facts">${head.slice(2).map((h, i) => `<div><dt>${h}</dt><dd>${r[i + 2]}</dd></div>`).join('')}</dl>`
      : '';
  const card = (r) => `<li class="card sheet sheet--press"><p class="card__name">${r[0]}</p><p>${r[1]}</p>${facts(r)}</li>`;
  return `<ul class="cards not-content">${rows.map(card).join('')}</ul>`;
}

export const cards = (html) => html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/g, tableToCards);
