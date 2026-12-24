/** Word: tracked changes, text formatted as hidden, and the paragraphs to search for placeholders. */
import { walk, attr, child, isOn } from './tree.mjs';
import { NS } from './package.mjs';
import { found, isLocalTarget } from './common.mjs';

const isWord = (node) => NS.word.includes(node.uri);
const TRACKED = /^(ins|del|moveFrom|moveTo|cellIns|cellDel|cellMerge|numberingChange|tblGridChange|\w+PrChange|tblPrExChange|customXml(Ins|Del|MoveFrom|MoveTo)RangeStart)$/;
const FIELD = /^\s*(?:INCLUDEPICTURE|INCLUDETEXT|LINK|HYPERLINK|IMPORT|RD|DDEAUTO|DDE)\b([\s\S]*)$/i;

const wordParts = (pkg) => pkg.parts.filter((n) => isWord(pkg.tree(n)));

/** true, false, or undefined when these run properties say nothing about hidden text. */
function vanishOf(rPr) {
  const node = child(rPr, 'vanish');
  return node ? isOn(attr(node, 'val')) : undefined;
}

function readStyles(pkg) {
  const styles = new Map();
  let base = false;
  let defaultParagraph;
  for (const name of wordParts(pkg)) {
    const root = pkg.tree(name);
    if (root.local !== 'styles') continue;
    base = vanishOf(child(child(child(root, 'docDefaults'), 'rPrDefault'), 'rPr')) ?? false;
    for (const style of root.children.filter((n) => n.local === 'style')) {
      const id = attr(style, 'styleId');
      styles.set(id, { vanish: vanishOf(child(style, 'rPr')), parent: attr(child(style, 'basedOn'), 'val') });
      if (attr(style, 'type') === 'paragraph' && attr(style, 'default') !== undefined && isOn(attr(style, 'default'))) defaultParagraph = id;
    }
  }
  const lookup = (id) => {
    const seen = new Set();
    for (let next = id; next !== undefined && !seen.has(next);) {
      seen.add(next);
      const style = styles.get(next);
      if (!style) return undefined;
      if (style.vanish !== undefined) return style.vanish;
      next = style.parent;
    }
    return undefined;
  };
  return { lookup, base, defaultParagraph };
}

/** The paragraphs of a part, each with its own runs (not those of a paragraph nested in one). */
function paragraphsOf(root) {
  const out = [];
  const visit = [{ node: root, paragraph: null }];
  while (visit.length) {
    const { node, paragraph } = visit.pop();
    let owner = paragraph;
    if (isWord(node) && node.local === 'p') {
      owner = { node, runs: [], text: '' };
      out.push(owner);
    }
    if (owner && isWord(node)) {
      if (node.local === 'r') owner.runs.push(node);
      else if (node.local === 't') owner.text += node.text;
      else if (node.local === 'tab' || node.local === 'br') owner.text += ' ';
    }
    for (let i = node.children.length - 1; i >= 0; i -= 1) visit.push({ node: node.children[i], paragraph: owner });
  }
  return out;
}

/**
 * The field codes of a part, each joined from the runs the program split it into. A field inside
 * a field has its own code, and the outer one goes on after it.
 */
function fieldCodes(root) {
  const codes = [];
  const open = [''];
  for (const node of walk(root)) {
    if (!isWord(node)) continue;
    if (node.local === 'fldChar') {
      const type = attr(node, 'fldCharType');
      if (type === 'begin') open.push('');
      else if (type === 'end' && open.length > 1) codes.push(open.pop());
    } else if (node.local === 'instrText') open[open.length - 1] += node.text;
    else if (node.local === 'fldSimple') codes.push(attr(node, 'instr') ?? '');
  }
  return [...codes, ...open];
}

/** Field switches whose next argument is a tip, a bookmark or a format, never a path to a file. */
const TAKES_TEXT = /^\\[*@#]$/;
/** The switches that depend on the field: \t is a frame in a hyperlink and a file in an inclusion. */
const TAKES_TEXT_IN = Object.freeze({ HYPERLINK: /^\\[lot]$/i, INCLUDETEXT: /^\\[cx]$/i });

/** The paths and addresses a field code pulls from the author's disk or network. */
function fieldTargets(code) {
  const rest = FIELD.exec(code)?.[1];
  if (rest === undefined) return [];
  const own = TAKES_TEXT_IN[code.trim().split(/[\s"\\]/)[0].toUpperCase()];
  const takesText = (s) => TAKES_TEXT.test(s) || (own?.test(s) ?? false);
  return[...rest.matchAll(/"([^"]*)"|([^\s"]+)/g)].map((m) => m[1] ?? m[2])
    .filter((a, i, list) => !takesText(list[i - 1] ?? ''))
    .filter((a) => !/^\\[A-Za-z*@#!]/.test(a) && /[\\/]|^[A-Za-z]:/.test(a) && isLocalTarget(a));
}

export function wordFindings(pkg) {
  const findings = [];
  const blocks = [];
  const styles = readStyles(pkg);
  for (const name of wordParts(pkg)) {
    const root = pkg.tree(name);
    let change = 0;
    for (const node of walk(root)) {
      if (isWord(node) && TRACKED.test(node.local)) {
        change += 1;
        findings.push(found('tracked-changes', name, `change ${change} (${node.local})`, attr(node, 'author')));
      }
      if (isWord(node) && (node.local === 'showingPlcHdr')) findings.push(found('placeholders', name, 'a content control still shows its prompt'));
    }
    if (root.local === 'styles' || root.local === 'numbering') continue;
    for (const code of fieldCodes(root)) {
      for (const target of fieldTargets(code)) findings.push(found('local-links', name, 'field code', target));
    }
    paragraphsOf(root).forEach((paragraph, i) => {
      const position = `paragraph ${i + 1}`;
      if (paragraph.text.trim()) blocks.push({ part: name, position, text: paragraph.text });
      const pStyle = attr(child(child(paragraph.node, 'pPr'), 'pStyle'), 'val') ?? styles.defaultParagraph;
      const hidden = paragraph.runs.filter((run) => {
        if (!run.children.some((n) => n.local === 't' && n.text.trim())) return false;
        const rPr = child(run, 'rPr');
        return vanishOf(rPr) ?? styles.lookup(attr(child(rPr, 'rStyle'), 'val')) ?? styles.lookup(pStyle) ?? styles.base;
      });
      if (hidden.length) {
        findings.push(found('hidden-text', name, position, hidden.flatMap((r) => r.children.filter((n) => n.local === 't').map((n) => n.text)).join('')));
      }
    });
  }
  return { findings, blocks };
}
