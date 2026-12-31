/** The name a wave, an agent or a runbook gets as a file: one component, never `..`. One rule for who writes and who checks. */
export function blackboardName(s) {
  const clean = String(s).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80);
  // "." is allowed in the class above, so ".." survived and walked one level up.
  return /^\.+$/.test(clean) ? '_' : clean;
}
