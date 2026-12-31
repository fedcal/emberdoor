/**
 * Planned invoices against the list of a tax pack: details, mentions, rate and numbers. Node standard
 * library only.
 *
 *   ruleFindings(rows, data, { jurisdiction, rates, tolerance })   { findings, unmeasured, notes }
 *
 * The pack says what is asked and when; this file holds no rule of any country. A detail that depends on
 * the case is judged from the field circumstances. A row that does not fill it is not measured: whether a
 * customer owes the tax cannot be seen in the amounts.
 */

import { kernel } from './kernel.mjs';
import { numberGaps } from './numbering.mjs';
import { compareTax } from './tax-amount.mjs';

const NONE = 'none';
const MAX_NAMES = 10;
/** Rows by their id, so that a note can be followed up. */
const named = (rows) => `${rows.slice(0, MAX_NAMES).map((r) => kernel.brief(r.id)).join(', ')}${rows.length > MAX_NAMES ? ` and ${rows.length - MAX_NAMES} more` : ''}`;
const at = (r) => `invoice ${kernel.brief(r.number)}  ${kernel.brief(r.id)}`;
const holds = (list, circumstances) => (list ?? []).some((c) => circumstances.includes(c));
/** Two texts a reader takes for the same: capitals, kinds of dash and of apostrophe, and spaces do not count. */
const plain = (s) => String(s).normalize('NFKC').toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();

/** The circumstances of a row, or why they cannot be used. */
function circumstancesOf(row, circumstances) {
  const known = circumstances.map((c) => c.id);
  if (!kernel.isFilled(row.circumstances)) return { unmeasured: `${at(row)}: circumstances is empty. Ask who owes the tax and whether the sale is special; the words are ${known.join(', ')}, or ${NONE}` };
  const said = [].concat(row.circumstances).map((c) => String(c).trim());
  const strange = said.filter((c) => c !== NONE && !known.includes(c));
  if (strange.length) return { finding: { at: at(row), rule: 'unknown-circumstance', message: `${strange.map((c) => kernel.brief(c)).join(', ')} is not a word of this tax pack`, why: `It knows ${known.join(', ')}, and ${NONE}` } };
  if (said.includes(NONE) && said.length > 1) return { finding: { at: at(row), rule: 'unknown-circumstance', message: `${NONE} stands beside ${said.filter((c) => c !== NONE).join(', ')}`, why: 'It is one or the other' } };
  const clash = circumstances.filter((c) => c.notWith && said.includes(c.id) && holds(c.notWith.words, said))[0];
  if (clash) return { finding: { at: at(row), rule: 'circumstances-exclude-each-other', message: `${clash.id} stands beside ${clash.notWith.words.filter((w) => said.includes(w)).join(', ')}`, why: `${clash.notWith.article}: ${clash.notWith.rule}` } };
  return { said: said.filter((c) => c !== NONE) };
}

const asked = (field, said) => (field.whenAny ? holds(field.whenAny, said) : !holds(field.unlessAny, said));

function missingDetails(row, fields, said) {
  return fields.filter((f) => !f.onlyNote && !f.isRate && asked(f, said)).flatMap((f) => {
    const empty = f.fields.filter((name) => !kernel.isFilled(row[name]));
    return empty.length ? [{ at: at(row), rule: 'missing-detail', message: `${empty.join(', ')} ${empty.length === 1 ? 'is' : 'are'} empty. ${f.article} asks for ${f.detail}`, why: `Read ${f.sources.at(-1).url}` }] : [];
  });
}

function missingMentions(row, mentions, said) {
  const written = [].concat(row.mentions ?? []).map(plain);
  // taxNote is prose: only a whole part of it counts, so "no reverse charge applies" is not the mention.
  const parts = String(row.taxNote ?? '').split(/[.;:,()\n]/).map(plain);
  // "Reverse charge - Art. 196" is the mention with its article; "Reverse charge - not applicable" is not.
  const holdsMention = (part, text) => part === text || (part.startsWith(text) && /^[- ]?(ex )?art(\b|icle|icolo)/.test(part.slice(text.length)));
  return mentions.filter((m) => said.includes(m.when)).flatMap((m) => {
    if (m.freeWords) return written.some(Boolean) ? [] : [{ at: at(row), rule: 'missing-mention', message: `mentions is empty. ${m.article} asks for ${m.freeWords}`, why: `The article fixes no words for it. Read ${m.sources[0].url}` }];
    const accepted = Object.values(m.texts);
    if (accepted.map(plain).some((text) => parts.some((p) => holdsMention(p, text)) || written.some((w) => w.includes(text)))) return [];
    return [{ at: at(row), rule: 'missing-mention', message: `the mention "${accepted[0]}" is missing. ${m.article} asks for it: ${m.when}`, why: `Write it in mentions. Accepted here: ${accepted.join('; ')}. For another language, read ${m.sources[0].url}` }];
  });
}

const day = (row) => (kernel.isDate(row.suppliedOn) ? row.suppliedOn : row.plannedOn);
const inForce = (rates, on) => rates.filter((r) => r.validFrom <= on && !(kernel.isDate(r.validTo) && r.validTo < on));
const number = (text) => String(text).trim().replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/** The rate of a row: empty with no table is a question nobody answered, and never a pass. */
function rateOf(row, field, said, { rates, jurisdiction }) {
  if (!field) return {};
  const filled = kernel.isFilled(row.taxRate);
  if (!asked(field, said)) return filled ? {} : { without: true };
  const table = rates.length ? inForce(rates, day(row)) : [];
  if (!table.length) {
    if (filled) return { unlisted: true };
    return { unmeasured: `${at(row)}: taxRate is empty, and the register tax-rates has no rate for ${jurisdiction} on ${day(row)}. Which rate applies, and which page of the authority says so?` };
  }
  const known = [...new Set(table.map((r) => number(r.taxRate)))];
  if (!filled) return { finding: { at: at(row), rule: 'missing-detail', message: `taxRate is empty. ${field.article} asks for ${field.detail}`, why: `Your table has ${known.join(', ')} for that day. Which one fits this sale is a question for the adviser` } };
  return known.includes(number(row.taxRate)) ? {} : { finding: { at: at(row), rule: 'rate-not-in-table', message: `the rate ${kernel.brief(row.taxRate)} is not in the register tax-rates for ${jurisdiction} on ${day(row)}`, why: `Your table has ${known.join(', ')} for that day` } };
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** What a circumstance let a row leave out, and what was only seen to be there. */
function excused(rows, { requiredFields, mandatoryMentions, appliesFrom }) {
  const holding = (word) => rows.filter((r) => [].concat(r.circumstances ?? []).includes(word));
  const early = appliesFrom ? rows.filter((r) => kernel.isDate(r.plannedOn) && r.plannedOn < appliesFrom.date).length : 0;
  return [
    ...requiredFields.filter((f) => f.tellWhenLeftOut).flatMap((f) => {
      const [empty, filled] = [true, false].map((e) => f.unlessAny.flatMap(holding).filter((r) => f.fields.some((name) => !kernel.isFilled(r[name])) === e));
      const word = f.unlessAny.join(', ');
      return [
        ...(empty.length ? [`${count(empty.length, 'row leaves', 'rows leave')} ${f.fields.join(', ')} empty because of ${word}: ${named(empty)}. ${f.tellWhenLeftOut} That this customer has none is for the adviser to confirm.`] : []),
        ...(filled.length ? [`${word} is written, and ${f.fields.join(', ')} holds a number: ${named(filled)}. One of the two may be wrong.`] : []),
      ];
    }),
    ...mandatoryMentions.filter((m) => m.freeWords && holding(m.when).length).map((m) => `${m.article} asks for ${m.freeWords}. The words of this annotation were not compared: read what mentions holds.`),
    ...(early ? [`${count(early, 'row is', 'rows are')} planned before ${appliesFrom.date}. ${appliesFrom.article}: ${appliesFrom.rule}.`] : []),
  ];
}

function notesOf(rows, fields, judged, tolerance) {
  const unsaid = fields.filter((f) => f.onlyNote).flatMap((f) => {
    const n = rows.filter((r) => f.fields.some((name) => !kernel.isFilled(r[name]))).length;
    return n ? [`${count(n, 'row leaves', 'rows leave')} ${f.fields.join(', ')} empty. ${f.article} asks for ${f.detail}: nobody can see here whether that is the case.`] : [];
  });
  const [unlisted, without, uncompared] = ['unlisted', 'without', 'uncompared'].map((k) => judged.filter((j) => j[k]).length);
  const [tolerated, rated] = ['tolerated', 'rateWithoutTax'].map((k) => judged.filter((j) => j[k]).map((j) => j.row));
  return [
    ...unsaid,
    ...(tolerated.length ? [`Tax is further than one smallest unit from net times rate, and was accepted because accounting.tolerances.invoiceTax is ${kernel.brief(tolerance)}: ${named(tolerated)}.`] : []),
    ...(rated.length ? [`taxRate is filled in, and circumstances says that no tax is charged: ${named(rated)}. Is the rate meant to be on the invoice?`] : []),
    ...(uncompared ? [`${count(uncompared, 'row has', 'rows have')} a tax amount that was not compared with net and rate, because of its circumstances.`] : []),
    ...(unlisted ? [`${count(unlisted, 'rate was', 'rates were')} not compared with a table: the register tax-rates has none for that day.`] : []),
    ...(without ? [`${count(without, 'row has', 'rows have')} no rate because of its circumstances. That this is right for the sale is for the adviser to confirm.`] : []),
  ];
}

export function ruleFindings(rows, data, { jurisdiction, rates = [], tolerance }) {
  const { circumstances, requiredFields, mandatoryMentions, numbering, noTaxWhen } = data.invoice;
  const rateField = requiredFields.find((f) => f.isRate);
  const judged = rows.map((row) => {
    const { said, ...problem } = circumstancesOf(row, circumstances);
    // What every invoice needs is asked for also when nobody said what is special about it.
    const always = requiredFields.filter((f) => said || (!f.whenAny && !f.unlessAny));
    const rate = said ? rateOf(row, rateField, said, { rates, jurisdiction }) : {};
    const usable = Boolean(said && rateField && !rate.finding && kernel.isFilled(row.taxRate) && asked(rateField, said));
    const tax = said ? compareTax(row, said, { noTaxWhen, usable, tolerance }) : {};
    return {
      ...rate, row, uncompared: tax.uncompared && !rate.finding, rateWithoutTax: tax.rateWithoutTax, tolerated: tax.tolerated,
      findings: [...(problem.finding ? [problem.finding] : []), ...missingDetails(row, always, said ?? []), ...(said ? missingMentions(row, mandatoryMentions, said) : []), ...(rate.finding ? [rate.finding] : []), ...(tax.finding ? [{ at: at(row), ...tax.finding }] : [])],
      unmeasured: [problem.unmeasured, rate.unmeasured, tax.unmeasured].filter(Boolean),
    };
  });
  const gaps = numbering ? numberGaps(rows) : { findings: [], unmeasured: [] };
  return {
    findings: [...judged.flatMap((j) => j.findings), ...gaps.findings],
    unmeasured: [...new Set([...judged.flatMap((j) => j.unmeasured), ...gaps.unmeasured])],
    notes: [...notesOf(rows, requiredFields, judged, tolerance), ...excused(rows, data.invoice)],
  };
}
