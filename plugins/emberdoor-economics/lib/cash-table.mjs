/**
 * A forecast as a table to read. Node standard library only.
 *
 *   asTable(forecast, figures, notes)   Markdown; `figures` is what checkForecast() returned
 */

const cell = (s) => String(s).replace(/[\\|]/g, '\\$&').replace(/\s+/g, ' ');
export function asTable(f, figures, notes) {
  const c = f.currency;
  const { lowest, margin } = figures;
  const drop = margin && (margin.permille === 0
    ? `Cash is already used up in ${margin.week}, before any receipt is missing.`
    : `If all receipts came in ${margin.permille / 10}% lower, cash would be used up in ${margin.week}.`);
  return [
    `# Cash forecast, ${f.weeks[0].start} to ${f.weeks.at(-1).end}`, '',
    `Opening balance: ${f.weeks[0].opening} ${c}, the last balance of the bank export (${f.openingDate}).`, '',
    `Lowest week: week ${lowest.week}, ending ${lowest.ends}, closes at ${lowest.closing} ${c}.`, ...(drop ? ['', drop] : []), '',
    `| Week | From | To | Opening | Receipts | Payments | Closing |`, '|---:|---|---|---:|---:|---:|---:|',
    ...f.weeks.map((w) => `| ${w.week} | ${w.start} | ${w.end} | ${w.opening} | ${w.receipts} | ${w.payments} | ${w.closing} |`), '',
    '## Every line, and why it moves', '', '| Week | Day | Line | Amount | Driver |', '|---:|---|---|---:|---|',
    ...f.weeks.flatMap((w) => w.items.map((i) => `| ${w.week} | ${i.date} | ${cell(i.name)} | ${i.amount} | ${cell(i.driver)} |`)), '',
    ...(notes.length ? ['## To know', '', ...notes.map((n) => `- ${n}`), ''] : []),
  ].join('\n');
}
