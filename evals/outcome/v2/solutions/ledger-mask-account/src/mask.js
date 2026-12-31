/** An account number that can be printed: only its last four characters, and none of a number that short. */
export function maskAccount(number) {
  const clean = String(number).replace(/\s/g, '');
  const shown = clean.length > 4 ? clean.slice(-4) : '';
  return '*'.repeat(clean.length - shown.length) + shown;
}
