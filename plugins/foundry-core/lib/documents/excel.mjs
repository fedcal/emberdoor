/** Excel: hidden sheets, hidden rows and columns, and the cell texts to search for placeholders. */
import { walk, attr, child, isOn } from './tree.mjs';
import { NS, relationshipId } from './package.mjs';
import { found, safeId, isLocalTarget } from './common.mjs';

const isSheet = (node) => NS.excel.includes(node.uri);
const hiddenFlag = (node, name) => attr(node, name) !== undefined && isOn(attr(node, name));
const zero = (value) => value !== undefined && Number(value) === 0;

/** The text of a shared or inline string: its runs joined, without the phonetic guides. */
const stringText = (node) => node.children
  .flatMap((n) => (n.local === 't' ? [n.text] : n.local === 'r' ? [child(n, 't')?.text ?? ''] : []))
  .join('');

export function excelFindings(pkg) {
  const findings = [];
  const blocks = [];
  const sheetNames = new Map();
  const workbook = pkg.tree(pkg.main);
  // Every sheet element, also of a second list or one inside alternate content.
  const sheets = [...walk(workbook)].filter((n) => n.local === 'sheet' && isSheet(n));
  sheets.forEach((sheet, i) => {
    const link = pkg.rel(pkg.main, relationshipId(sheet));
    if (link) sheetNames.set(link.target.toLowerCase(), `sheet ${i + 1}`);
    const state = attr(sheet, 'state');
    if (state === 'hidden' || state === 'veryHidden') {
      findings.push(found('hidden-sheets', pkg.main, `sheet ${i + 1} (${state === 'veryHidden' ? 'very hidden' : 'hidden'})`, attr(sheet, 'name')));
    }
  });
  for (const name of pkg.parts) {
    const root = pkg.tree(name);
    if (!isSheet(root)) continue;
    const label = sheetNames.get(name.toLowerCase()) ?? 'sheet';
    if (root.local === 'sst') {
      root.children.filter((n) => n.local === 'si').forEach((si, i) => blocks.push({ part: name, position: `text ${i + 1}`, text: stringText(si) }));
    }
    for (const node of walk(root)) {
      if (node.local === 'row' && (hiddenFlag(node, 'hidden') || zero(attr(node, 'ht')))) {
        findings.push(found('hidden-rows-columns', name, `${label}, row ${safeId(attr(node, 'r'))}`));
      } else if (node.local === 'col' && (hiddenFlag(node, 'hidden') || zero(attr(node, 'width')))) {
        findings.push(found('hidden-rows-columns', name, `${label}, columns ${safeId(attr(node, 'min'))} to ${safeId(attr(node, 'max'))}`));
      } else if (node.local === 'sheetFormatPr' && hiddenFlag(node, 'zeroHeight')) {
        findings.push(found('hidden-rows-columns', name, `${label}, every row without its own height`));
      } else if (node.local === 'c') {
        const where = `${label}, cell ${safeId(attr(node, 'r'))}`;
        for (const link of (child(node, 'f')?.text ?? '').matchAll(/HYPERLINK\(\s*"([^"]*)"/gi)) {
          if (isLocalTarget(link[1])) findings.push(found('local-links', name, `${where}, formula`, link[1]));
        }
        const inline = child(node, 'is');
        if (inline) blocks.push({ part: name, position: where, text: stringText(inline) });
        else if (attr(node, 't') === 'str') blocks.push({ part: name, position: where, text: child(node, 'v')?.text ?? '' });
      } else if (/^(odd|even|first)(Header|Footer)$/.test(node.local)) {
        blocks.push({ part: name, position: `${label}, ${node.local}`, text: node.text });
      }
    }
  }
  return { findings, blocks };
}
