/** Who read the tax packs: the same facts in the packs, in the answer and on the pages, and nothing more. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { month, PLUGIN } from './helpers.mjs';

const DOCS = path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs');
const TOO_MUCH = /certif|approv|guarant|garant|complian|conforme/i;
const flat = (text) => text.replace(/\s+/g, ' ');
const pack = (id) => JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', `${id}-tax.json`), 'utf8'));

for (const id of ['eu', 'it', 'uk', 'us']) {
  test(`the ${id} pack says who read it, who reports that, and what was not reread`, () => {
    const { pack: header, data } = pack(id);
    const said = data.professionalReading[`${id}-tax`];
    for (const fact of [/Italian chartered accountant \(dottore commercialista\) read this list on 2026-12-31/, /The maintainer reports/, /Corrections made after that reading were not reread/, /not a legal or tax opinion/, /does not cover your own case/]) assert.match(said, fact);
    assert.equal(/qualified in Italy/.test(said), ['uk', 'us'].includes(id));
    assert.doesNotMatch(said, TOO_MUCH);
    assert.ok(header.verificationRequired.startsWith(said));
    assert.equal(header.lastReviewed, null, 'no named or written confirmation exists');
  });
}

test('the answer of a check repeats it for the pack it used, and not for its parent', () => {
  const said = month('uk-chain').run('check-records-chain.mjs', '--jurisdiction', 'uk', '--on', '2027-01-20').report.notes;
  assert.equal(said.filter((n) => n === pack('uk').data.professionalReading['uk-tax']).length, 1);
  const it = month('eu-invoices').run('check-invoice-rules.mjs', '--jurisdiction', 'it', '--on', '2027-01-20').report.notes;
  assert.equal(it.filter((n) => /chartered accountant/.test(n)).length, 1);
});

const FACTS = {
  en: [/Italian chartered accountant/, /31 December 2026/, /maintainer reports/, /after that reading were not reread/, /not a legal or tax opinion/, /your own case/, /qualified in Italy/],
  it: [/dottore commercialista/, /31 dicembre 2026/, /il maintainer riferisce/i, /dopo quella lettura non sono state rilette/, /non è un parere legale o fiscale/, /tuo caso/, /abilitato in Italia/],
};
for (const [lang, facts] of Object.entries(FACTS)) {
  for (const page of ['how-to/prepare-invoices-and-tax-facts.md', 'plugins/accounting.md', 'start/limits.md']) {
    test(`${lang}/${page} says the same facts and no more`, { skip: !fs.existsSync(DOCS) && 'an installed copy' }, () => {
      const parts = fs.readFileSync(path.join(DOCS, lang, page), 'utf8').split(/\n\n|\n(?=- )/);
      const mine = parts.map(flat).filter((p) => facts[0].test(p));
      assert.equal(mine.length, 1);
      for (const fact of facts) assert.match(mine[0], fact);
      assert.doesNotMatch(mine[0], TOO_MUCH);
    });
  }
  test(`no ${lang} page of the plugins still says that no tax pack exists`, { skip: !fs.existsSync(DOCS) && 'an installed copy' }, () => {
    for (const page of ['accounting', 'tax']) assert.doesNotMatch(flat(fs.readFileSync(path.join(DOCS, lang, 'plugins', `${page}.md`), 'utf8')), /tax pack exists yet|non esiste ancora/i);
  });
}
