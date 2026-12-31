/** No link is broken by a conversion, from a left file, from HTML or inside a format (finding H2). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, exists, planAndApply, project } from './normalise-helpers.mjs';

after(cleanup);
const DOC = 'Title\n=====\n\ntext\n';

test('a document that a left file still names keeps its name, whatever way it is named', () => {
  const cases = {
    include: { 'index.rst': '.. include:: part.rst\n', 'part.rst': DOC },
    toctree: { 'index.rst': 'I\n=\n\n.. toctree::\n\n   part\n', 'part.rst': DOC },
    role: { 'index.rst': 'I\n=\n\nsee :doc:`part`\n', 'part.rst': DOC },
    link: { 'index.rst': 'I\n=\n\n`x <part.rst>`_ :ref:`y`\n', 'part.rst': DOC },
    html: { 'README.md': '# R\n\n<a href="docs/part.rst">x</a>\n', 'docs/part.rst': DOC },
    encoded: { 'README.md': '# R\n\n[x](my%20part.rst) <br/> <a href="my%20part.rst">y</a>\n', 'my part.rst': DOC },
  };
  for (const [name, files] of Object.entries(cases)) {
    const root = project(files);
    const { plan } = planAndApply(root);
    const file = Object.keys(files).find((f) => f.endsWith('part.rst'));
    assert.ok(exists(root, file), `${name}: ${plan.out}`);
    assert.match(plan.out, /left +.*part\.rst .*(names it|would break)/, name);
  }
});

test('a link of Org to a heading is not taken for a file', () => {
  const root = project({ 'a.org': '* A\n\n[[*A][see]]\n' });
  const { plan } = planAndApply(root);
  assert.match(plan.out, /left +a\.org/, plan.out);
});
