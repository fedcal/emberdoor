/**
 * A Markdown text as the tree, and the account of where each of its characters went: `{ blocks, contents, left,
 * pieces }`. The pieces are proven by check/whole.mjs, which uses nothing of this parser.
 */
import { assemble, shown } from './assemble.mjs';
import { blocksOf } from './blocks.mjs';
import { inlineTokens } from './inline.mjs';
import { definedTwice } from './labels.mjs';
import { budget, emptyLedger, listPiece, MOST_BLOCKS, MOST_NODES } from './ledger.mjs';
import { endOf, linesOf } from './lines.mjs';
import { claims, inOrder } from './pieces.mjs';
import { treeOf } from './tree.mjs';
import { viewOf } from './view.mjs';

/** YAML at the top is shown as it is written: GitHub makes a table of it. */
function frontMatter(lines, said) {
  const end = lines[0].text === '---' ? lines.findIndex((line, i) => i > 0 && line.text === '---') : -1;
  if (end === -1) return { head: [], rest: lines };
  for (const { at } of [lines[0], lines[end]]) said.say('front', at, at + 3);
  return { head: [{ type: 'code', language: 'yaml', lines: lines.slice(1, end), from: endOf(lines[0]) }], rest: lines.slice(end + 1) };
}

/** The lines of a code block, each with its place. What a list or a quote took from a tab is given back as spaces. */
function codeText(shared, { lines }) {
  const { said, left } = shared;
  const texts = lines.map((line, i) => {
    const from = line.at - (line.pad > 0 ? 1 : 0);
    if (i > 0) said.say('line', endOf(lines[i - 1]), from);
    if (line.pad > 0) said.say('pad', from, line.at, { columns: line.pad });
    if (line.text !== '') said.say('same', line.at, endOf(line));
    return shown(`${' '.repeat(line.pad)}${line.text.replaceAll('\t', '    ')}`, left);
  });
  return texts.join('\n');
}

/** How the tree reads the words of a block, and says where the block begins. */
function reader(shared) {
  const begin = (type, from, quotes, level) => shared.said.say('block', from, from, { type, quotes, ...(level ? { level } : {}) });
  return {
    nodes: shared.nodes,
    words(type, raw, { quotes, level }) {
      const place = shared.said.place();
      begin(type, raw.from, quotes, level);
      const read = assemble(inlineTokens(raw, shared), raw, shared);
      // A paragraph of comments only: nothing of it is drawn.
      if (type === 'paragraph' && read.nodes.length === 0) { shared.said.drop(place); return null; }
      return read;
    },
    code(block, quotes) {
      const [first] = block.lines;
      begin('code', first ? first.at - (first.pad > 0 ? 1 : 0) : block.from, quotes);
      return codeText(shared, block);
    },
  };
}

export function markdown(source) {
  const [left, said] = [emptyLedger(), claims()];
  const shared = {
    source, left, said, references: new Map(), used: new Set(), definitions: [],
    count: budget(MOST_BLOCKS, 'too-many-blocks'), nodes: budget(MOST_NODES, 'too-many-nodes'),
    list(kind, from, to, more) { said.say('left', from, to, more); listPiece(left, kind, source, from, to); },
  };
  const { head, rest } = frontMatter(linesOf(source), said);
  if (source.startsWith('\ufeff')) said.say('first', 0, 1);
  const tree = treeOf([...head, ...blocksOf(viewOf((at) => rest[at]), shared).blocks], reader(shared));
  // A definition that no link uses is as hidden as a comment: it is one of them.
  for (const { label, from, to, first } of shared.definitions) shared.list(first && shared.used.has(label) ? 'references' : 'comments', from, to);
  left.omitted.sort((one, other) => one.from - other.from);
  return { ...tree, left, pieces: inOrder(said.all(), source.length), twice: definedTwice(source, shared) };
}
