/**
 * The variables of a shell that any program needs to start and to find its own files: no secret has one of these names. Node standard
 * library only.
 *
 *   plainFrom(env, own) -> the plain ones of `env`, and the ones that `own` names
 *
 * Windows writes some of the plain ones in another case; a name in `own` is exact.
 */
const PLAIN = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'TMPDIR', 'TEMP', 'TMP', 'CI', 'SystemRoot', 'ComSpec', 'PATHEXT', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ProgramFiles'];

export function plainFrom(env, own = []) {
  const plain = new Set(PLAIN.map((n) => n.toLowerCase()));
  return Object.fromEntries(Object.entries(env).filter(([name]) => plain.has(name.toLowerCase()) || own.includes(name)));
}
