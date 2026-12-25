/**
 * What a page draws of a tree, in the order in which it is read, as one flat list: where a block begins, its texts
 * with their marks, line breaks, links, numbers of items and ticked boxes. `stream.mjs` makes the same list from the
 * source alone, and `whole.mjs` compares the two.
 */
export const FLAGS = Object.freeze(['strong', 'emphasis', 'struck']);
const flagsOf = (node) => FLAGS.filter((flag) => node[flag] === true).join();

/** Two texts side by side with the same marks are one: nobody sees where one ends. */
function say(seen, k, text, flags) {
  const last = seen.at(-1);
  if (text === '') return;
  if (k === 'text' && last?.k === k && last.flags === flags) seen[seen.length - 1] = { ...last, text: last.text + text };
  else seen.push({ k, text, flags });
}

function inline(seen, nodes) {
  for (const node of nodes) {
    if (node.type === 'text' || node.type === 'code') say(seen, node.type, node.text, flagsOf(node));
    else if (node.type === 'break') seen.push({ k: 'break' });
    else if (node.type === 'link') {
      seen.push({ k: 'link' });
      inline(seen, node.children);
      seen.push({ k: 'end', link: node });
    } else seen.push({ k: 'unknown' });
  }
}

/** `around` is what holds the block: how many quotes, and how many items. */
const SEEN = {
  paragraph: (seen, around, node) => { seen.push({ k: 'block', type: 'paragraph', ...around }); inline(seen, node.children); },
  heading: (seen, around, node) => { seen.push({ k: 'block', type: 'heading', level: node.level, ...around }); inline(seen, node.children); },
  code(seen, around, node) {
    if (node.language !== '') seen.push({ k: 'language', text: node.language });
    seen.push({ k: 'block', type: 'code', ...around });
    say(seen, 'lines', node.text, '');
  },
  quote: (seen, { quotes, items }, node) => all(seen, { quotes: quotes + 1, items }, node.blocks),
  list(seen, { quotes, items }, node) {
    node.items.forEach((item, i) => {
      seen.push({ k: 'item', number: node.ordered ? node.start + i : null, items });
      if (item.checked !== null) seen.push({ k: 'box', checked: item.checked });
      all(seen, { quotes, items: items + 1 }, item.blocks);
    });
  },
  table(seen, around, node) {
    [node.head, ...node.rows].forEach((row, line) => {
      row.forEach((cell, i) => {
        seen.push({ k: 'block', type: 'cell', row: i > 0 ? '' : line === 0 ? 'head' : 'next', ...around });
        inline(seen, cell);
      });
    });
  },
};

function all(seen, around, blocks) {
  for (const block of blocks) SEEN[block.type](seen, around, block);
}

export function drawn(blocks) {
  const seen = [];
  all(seen, { quotes: 0, items: 0 }, blocks);
  return seen;
}

/** The headings with their words, as the table of contents must have them. */
export function headingsIn(blocks) {
  const wordsOf = (nodes) => nodes.map((node) => (node.type === 'link' ? wordsOf(node.children) : (node.text ?? ' '))).join('');
  const inside = { quote: (node) => headingsIn(node.blocks), list: (node) => node.items.flatMap((item) => headingsIn(item.blocks)) };
  return blocks.flatMap((node) => {
    if (node.type === 'heading') return [{ id: node.id, level: node.level, text: wordsOf(node.children).trim() }];
    return inside[node.type]?.(node) ?? [];
  });
}
