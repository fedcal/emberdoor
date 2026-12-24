/**
 * The text of a document check. Values read from the file (names, addresses, comment text) are
 * masked unless asked for. The summary comes last, because the check runner keeps the end.
 * No wording here may say that a file is safe, clean to send or compliant.
 */
import { CLASSES, CLASSES_OF, NOT_LOOKED_AT } from './inspect.mjs';

const PER_CLASS = 20;

/** Files inside the file, which nobody opened: named, so that a person can check each one alone. */
const namesOf = (list) => [...list.slice(0, PER_CLASS).map(printable), ...(list.length > PER_CLASS ? [`and ${list.length - PER_CLASS} more`] : [])].join(', ');
const KIND = { word: 'Word document', excel: 'Excel workbook', powerpoint: 'PowerPoint presentation' };

/** Text from a file may hold terminal control sequences or direction overrides. */
export const printable = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ');

const value = (v, show) => {
  if (v === undefined || v === '') return '';
  if (!show) return ` [hidden, ${[...v].length} characters]`;
  const text = printable(v);
  return `: ${text.length > 120 ? `${text.slice(0, 120)}…` : text}`;
};

function lines(findings, show) {
  const out = [];
  for (const cls of Object.keys(CLASSES)) {
    const list = findings.filter((f) => f.class === cls);
    for (const f of list.slice(0, PER_CLASS)) out.push(`  ${cls}  ${printable(f.part)}, ${printable(f.position)}${value(f.value, show)}`);
    if (list.length > PER_CLASS) out.push(`  ${cls}  and ${list.length - PER_CLASS} more`);
  }
  return out;
}

export function report({ kind, findings, allowed, embedded = [], opaque = [] },{ show = false, allow = [] } = {}) {
  const out = [`document check: ${KIND[kind]}`];
  if (findings.length) out.push('', 'Found:', ...lines(findings, show));
  if (allowed.length) out.push('', 'Allowed for this run:', ...lines(allowed, show));
  const inside = embedded.length ? `, ${embedded.length} embedded file(s) not checked` : '';
  const classes = [...new Set(findings.map((f) => f.class))];
  out.push(
    '',
    `Looked at: ${CLASSES_OF[kind].join(', ')}.`,
    `Not looked at: ${NOT_LOOKED_AT.join(', ')}.`,
    ...(embedded.length ? [`Embedded files not checked: ${embedded.length} (${namesOf(embedded)}).`] : []),
    ...(opaque.length ? [`Parts not looked at: ${opaque.join(', ')}.`] : []),
    ...(allow.length ?[`Allowed: ${allow.join(', ')}.`] : []),
    findings.length
      ? `Result: ${findings.length} item(s) in ${classes.length} class(es)${inside}. Exit 1.`
      : `Result: review. Nothing found in the classes looked at${inside}; a person still has to read the file. Exit 0.`,
  );
  return out.join('\n');
}
