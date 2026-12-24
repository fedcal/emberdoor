/** PowerPoint: speaker notes, hidden slides, and the slide texts to search for placeholders. */
import { walk, attr, child, isOn } from './tree.mjs';
import { NS, relationshipId } from './package.mjs';
import { found } from './common.mjs';

/** Shapes of a notes page that the program fills by itself. */
const AUTOMATIC = new Set(['sldNum', 'dt', 'hdr', 'ftr', 'sldImg']);

const paragraphText = (p) => [...walk(p)].filter((n) => n.local === 't').map((n) => n.text).join('');
const paragraphs = (root) => [...walk(root)].filter((n) => n.local === 'p' && !NS.powerpoint.includes(n.uri));

/** The text a person typed on a notes page. */
function notesText(root) {
  const automatic = new Set();
  for (const shape of [...walk(root)].filter((n) => n.local === 'sp')) {
    if ([...walk(shape)].some((n) => n.local === 'ph' && AUTOMATIC.has(attr(n, 'type')))) {
      for (const p of paragraphs(shape)) automatic.add(p);
    }
  }
  return paragraphs(root).filter((p) => !automatic.has(p)).map(paragraphText).join(' ').trim();
}

export function powerpointFindings(pkg) {
  const findings = [];
  const blocks = [];
  const order = new Map();
  const list = child(pkg.tree(pkg.main), 'sldIdLst')?.children.filter((n) => n.local === 'sldId') ?? [];
  list.forEach((slide, i) => {
    const link = pkg.relationships.find((r) => r.source === pkg.main && r.id === relationshipId(slide));
    if (link) order.set(link.target.toLowerCase(), `slide ${i + 1}`);
  });
  const slideOfNotes = (name) => {
    const back = pkg.relationships.find((r) => r.source === name && r.type === 'slide' && !r.external);
    return order.get(back?.target.toLowerCase()) ?? 'a slide';
  };
  for (const name of pkg.parts) {
    const root = pkg.tree(name);
    const isSlide = root.local === 'sld' && NS.powerpoint.includes(root.uri);
    const isNotes = root.local === 'notes' && NS.powerpoint.includes(root.uri);
    const isChart = root.local === 'chartSpace' || root.local === 'dataModel';
    if (!isSlide && !isNotes && !isChart) continue;
    const label = isSlide ? order.get(name.toLowerCase()) ?? 'a slide not in the show list' : isNotes ? `notes of ${slideOfNotes(name)}` : 'a chart or diagram';
    if (isSlide && attr(root, 'show') !== undefined && !isOn(attr(root, 'show'))) findings.push(found('hidden-slides', name, label));
    if (isNotes) {
      const text = notesText(root);
      if (text) findings.push(found('speaker-notes', name, label, text));
    }
    paragraphs(root).forEach((p, i) => {
      const text = paragraphText(p);
      if (text.trim()) blocks.push({ part: name, position: `${label}, paragraph ${i + 1}`, text });
    });
  }
  return { findings, blocks };
}
