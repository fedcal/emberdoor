/**
 * `emberdoor locales check <folder> --source <language>`: exit 0 the languages match, 1 they differ, 2 something could
 * not be measured. `--record` keeps a check-result.v1 made by the kernel check runner.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCheck, writeCheckResult } from '../checks.mjs';
import { FORMS, checkLocales } from './check.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const USAGE = 'Usage: emberdoor locales check <folder> --source <language> [--target <a,b>] [--form NFC|NFD|NFKC|NFKD] [--record]';
const MOST = 200;
const LANGUAGES = /^[A-Za-z0-9_-]{2,35}(?:,[A-Za-z0-9_-]{2,35})*$/;
const plain = (s) => s.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '?');

function parse(args) {
  const o = { folder: null, source: null, target: null, form: null, record: false };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--record') o.record = true;
    else if (['--source', '--target', '--form'].includes(a) && args[i + 1] !== undefined) { o[a.slice(2)] = args[i + 1]; i += 1; } else if (!a.startsWith('--') && o.folder === null) o.folder = a;
    else return null;
  }
  const ok = o.folder && LANGUAGES.test(o.source ?? '') && !o.source.includes(',') && (o.target === null || LANGUAGES.test(o.target)) && (o.form === null || FORMS.includes(o.form));
  return ok ? o : null;
}

/** `{ code, text }`. Also what scripts/locale-check.mjs prints. */
export function localeReport(args) {
  const o = parse(args);
  if (!o) return { code: 2, text: USAGE };
  const r = checkLocales(path.resolve(o.folder), { source: o.source, targets: o.target?.split(',') ?? null, form: o.form });
  if (r.stopped) return { code: 2, text: `could-not-measure: ${plain(r.stopped)}` };
  const list = (all) => [...all.slice(0, MOST).map((l) => `  ${plain(l)}`), ...(all.length > MOST ? [`  and ${all.length - MOST} more`] : [])];
  const code = r.unread.length ? 2 : r.found.length ? 1 : 0;
  return {
    code,
    text: [
      ...r.languages.map((l) => `${l.language}: ${l.same} of ${l.of} keys${l.pages ? `, ${l.pages} of ${r.pages} pages, compared by name only` : ''}`),
      ...(r.found.length ? [`${r.found.length} difference(s):`, ...list(r.found)] : []),
      ...(r.unread.length ? ['could not measure:', ...list(r.unread)] : []),
      ...(r.leftOut.length ? [`left out: ${plain(r.leftOut.slice(0, 20).join(', '))} (not a language Node knows, or not a language file)`] : []),
      `Unicode form: ${o.form ?? 'not checked (choose one with --form)'}. Plural forms: CLDR ${process.versions.cldr}. Whether a translation is right is not checked.`,
    ].join('\n'),
  };
}

export async function localesCommand([sub, ...args], { root }) {
  if (sub !== 'check') { console.error(USAGE); return 2; }
  const { code, text } = localeReport(args);
  console.log(text);
  const o = parse(args);
  if (!o?.record) return code;
  const rest = ['--source', o.source, ...(o.target ? ['--target', o.target] : []), ...(o.form ? ['--form', o.form] : [])];
  const result = await runCheck({ plugin: 'emberdoor-core', checkId: 'locale-check', kind: 'script', target: 'scripts/locale-check.mjs', args: [path.resolve(o.folder), ...rest] }, { pluginDir: PLUGIN });
  console.log(`Recorded as ${result.status}: ${writeCheckResult(root, result)}`);
  return result.status === 'could-not-measure' ? 2 : code;
}
