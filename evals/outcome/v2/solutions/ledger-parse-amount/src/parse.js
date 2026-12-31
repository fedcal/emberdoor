/** Integer cents from a typed amount: '12', '12.3' and '12.30' are valid, with an optional leading minus. */
export function parseCents(text) {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(text).trim());
  if (!m) throw new TypeError('not an amount');
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
  return m[1] ? -cents : cents;
}
