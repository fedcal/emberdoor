/**
 * The licence notices of the npm packages whose code we give to others. The desktop app writes them in THIRD-PARTY-NOTICES.md
 * (desktop/scripts/licences.mjs) and the site on a page (site/scripts/gen-notices.mjs). Node standard library only.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/** The package that a file belongs to, or undefined. In a package inside another one, it is the inner. */
export const packageOf = (file) => /.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(file)?.[1].replaceAll('\\', '/');

const text = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim();
const isLicence = (name) => /^licen[cs]e([.-].+)?$/i.test(name);

/**
 * { name, version, licence, text } of the package installed in `folder`. The licence can be a file or a folder of files. A package that
 * has none states its licence in package.json, and then that statement is reproduced.
 */
export function noticeOf(folder) {
  const { name, version, license, author, repository } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
  const found = readdirSync(folder).filter(isLicence).sort()[0];
  const at = found && path.join(folder, found);
  const files = !at ? [] : statSync(at).isDirectory() ? readdirSync(at).sort().map((f) => path.join(at, f)) : [at];
  const stated = `The package has no licence file. It states: licence ${license}${author ? `, author ${author.name ?? author}` : ''}${repository ? `, source ${repository.url ?? repository}` : ''}.`;
  return { name, version, licence: license, text: files.length ? files.map(text).join('\n\n') : stated };
}

/** One notice in Markdown, under a heading that names the package, its version and its licence. */
export const noticeBlock = (n) => {
  const fence = '`'.repeat(Math.max(3, ...[...n.text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `### ${n.name} ${n.version} (${n.licence})\n\n${fence}text\n${n.text}\n${fence}\n`;
};
