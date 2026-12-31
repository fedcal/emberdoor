/**
 * The text of ISO, IEC, CIS, PCI SSC and AICPA is never repeated: identifiers and our own words only. The old titles and sentences
 * are kept here as SHA-256, so that this file does not repeat them either.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (rel) => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8');
const PACK = 'plugins/emberdoor-legal/packs/global-baseline.json';
const PAGES = ['en', 'it'].map((l) => `site/src/content/docs/${l}/reference/packs.md`);
const digest = (text) => createHash('sha256').update(text.replace(/\s+/g, ' ').trim().toLowerCase()).digest('hex');
const pack = JSON.parse(read(PACK));
const iso = pack.controls.filter((c) => c.controlId.startsWith('gbl-iso'));
const sold = pack.controls.filter((c) => /^gbl-(?:iso|soc2)/.test(c.controlId));

/** The control ids that records of projects already hold, and what each one points to. */
const POINTS_TO = {
  'gbl-iso27001-a5-1-policy': 'ISO/IEC 27001:2022 Annex A 5.1',
  'gbl-iso27001-a5-15-access': 'ISO/IEC 27001:2022 Annex A 5.15',
  'gbl-iso27001-a5-19-suppliers': 'ISO/IEC 27001:2022 Annex A 5.19',
  'gbl-iso27001-a5-23-cloud': 'ISO/IEC 27001:2022 Annex A 5.23',
  'gbl-iso27001-a5-24-incident': 'ISO/IEC 27001:2022 Annex A 5.24 and A 5.26',
  'gbl-iso27001-a5-30-continuity': 'ISO/IEC 27001:2022 Annex A 5.30',
  'gbl-iso27001-a5-34-pii': 'ISO/IEC 27001:2022 Annex A 5.34',
  'gbl-iso27001-a6-3-training': 'ISO/IEC 27001:2022 Annex A 6.3',
  'gbl-iso27001-a8-8-vulns': 'ISO/IEC 27001:2022 Annex A 8.8',
  'gbl-iso27001-a8-10-deletion': 'ISO/IEC 27001:2022 Annex A 8.10',
  'gbl-iso27001-a8-12-leakage': 'ISO/IEC 27001:2022 Annex A 8.12',
  'gbl-iso27001-a8-15-logging': 'ISO/IEC 27001:2022 Annex A 8.15 and A 8.16',
  'gbl-iso27001-a8-24-crypto': 'ISO/IEC 27001:2022 Annex A 8.24',
  'gbl-iso27001-a8-25-sdlc': 'ISO/IEC 27001:2022 Annex A 8.25, A 8.26 and A 8.28',
  'gbl-iso27001-a8-31-envsep': 'ISO/IEC 27001:2022 Annex A 8.31 and A 8.32',
  'gbl-iso27701-role': 'ISO/IEC 27701:2025',
  'gbl-iso27701-minimisation': 'ISO/IEC 27701:2025',
};
const OLD_TITLES = new Set([
  '1bdd272faf0000136550a3d0f55a34b01eea72a5066897055d76aa352ce9f891',
  '24cf5f2359df04ab95282dd1254a02b90e296be94b5a0d79908e72c708b39ca7',
  '3427b291f7894fd5f68a83b2ce98a4d374c386c74d6cfaf01157c668c4f81a7a',
  '40b037709cfbbc7fc8bb639a3467cb18a3d6e0980d68f9b74641b9d31557e9aa',
  '4d6dd9a0aa09802ce442ad64ef8390f89ff4daa84d9ad2e8a2d4d8796e7c5e4a',
  '5c25640fec83da5266d86c3ea764cafd5af13b1501644e600bde8d57534f69b8',
  '667819a160edafc90fc79eb053228ea1f9b0d76747d065b1df5e77f04c3df811',
  '8173ead55e4daf2a4ffb9cab3c803df1eeb08c8ee9472a2380ec44f1569ede16',
  '851374ec24c30385803b8cd8ed36aa86c2a33d3d9f9ab09708c449ea660ffdb0',
  '93d85f6a73be3a0f29bb52674250b1c20022bd5d01e4776bb6e1910718ccfc40',
  '9645a6a85837c0923cc586ce60b46b4b37734c86247301492d0b57f8ae8f5f98',
  'a0a3280094c04abcfee8e8350ba64a27a28a61a28ec26c25dab150145839f4dc',
  'bce56360af562bf49ee3fb696770ecb7ff5b987a61802e67060ca68c80020ca8',
  'c705d6885088994ce3ff483c2b22c5c66044466f6125c9fe7412d1e8814bd265',
  'e681fa33806cc75b5b3ee9db99b7a4f41295a7efe27617f0dd952fff9139d95e',
  'e9d6249651ce9a22366c03107f22bdf2291f2fca87b0c350eed056c602353095',
]);
const OLD_SENTENCES = new Set([
  'ecdaab0fa9c7516d0f50b7608f906f83f7ea89c67bbb020b091f991ac3597736',
  'e0440f8b4bc3e548491a7ea20682e89b835edddb0c8987c453b5db355c3a778d',
  '2fd39cc7d2b4ea9565fcb9e7f1c5b77bf8756ebf8b961fb74585c1d51cac6688',
  '909ba43d23e420bd846147ac05083c848f6ebb23c22967c264347b0ce7945ba1',
  '5821e2c94cb4a33a43824779a64f7a45a3a86318977655c0d22a5b5878839602',
  '6797dc4b0e8ffc36356e5905ddb297c139553fa00d8f3df3a79df6f00a60311c',
  '4446b0f21a2693bd91e23b70f42ad66c07e644be8f665e532c6f86a1443b8726',
  '8308ea7ee9899bc25b66a006de041d5085a7b89cc03401558c213f19b2eb23be',
  'd0179be34709498887162e7be3e88e4d2da3c3e8ce34dd0654b0d3e271b87d36',
  '8e806fed0fff59a4f7e75e30ad0129e5bbc2b0123a7bf470d860de3044c7f2b5',
  '4c92ebc5121d1b84f5f0d7eb12f9d77531dac418c71a45129fd7dfd0c4a057a5',
  '5183af7d658095ab53febd2e55430df52e760ebf0e69f2992fd52ef83fec74db',
  '58cafbabfc9940a5fb237189275e82dd6ac1407fdabf297f6a197356d602e8b2',
  '0102a0aa69c0dc6efdbfc5f0756e650856bf24d5270242fd8eb8c4565fb55888',
  'f4cbc9f9330f27ef66e79d4620da563c1b1e01d9c3c0d35755d3c48d5107bc96',
  '929f11491cdee6a3a0d2ab1af14e019b38d454baa6637afc2c330d5c9a2a9249',
  '8a8b26b227767c4c2373a9d5c5dd34e6b377a610cd22f3f01fd206068ff71370',
  'fe85058dcdb6fb3b5a6a9dc84e170ac71fcb57f92698bc33c4b049f9c8f0e22e',
]);
const inBrackets = (text) => [...text.matchAll(/\((?:[^()]|\([^()]*\))*\)/g)].map((m) => m[0].slice(1, -1));

test('the ISO controls keep their ids and their numbers', () => {
  assert.deepEqual(Object.fromEntries(iso.map((c) => [c.controlId, c.instrument.replace(/\s*\(.*$/, '')])), POINTS_TO);
});

test('no title and no sentence of ISO/IEC 27001 or 27701 stands in the pack', () => {
  assert.deepEqual(iso.filter((c) => inBrackets(c.instrument).some((t) => OLD_TITLES.has(digest(t)))).map((c) => c.controlId), []);
  assert.deepEqual(iso.filter((c) => OLD_SENTENCES.has(digest(c.requirement))).map((c) => c.controlId), []);
  assert.deepEqual(sold.filter((c) => OLD_SENTENCES.has(digest(c.requirement))).map((c) => c.controlId), []);
});

test('each control of a text that is sold says that the text was not read, and that the check is ours', () => {
  assert.equal(sold.length, 20);
  for (const c of sold) {
    assert.equal(c.unverifiedCitation, true, c.controlId);
    assert.match(c.requirement, /^Not verified: the text [^.]+\. Our own check, not what a (?:clause|control|criterion) says: /, c.controlId);
  }
});

test('the generated pages of the packs do not repeat a title either', () => {
  for (const page of PAGES) {
    const rows = read(page).split('\n').filter((l) => l.includes('`gbl-iso'));
    assert.equal(rows.length, iso.length, page);
    assert.deepEqual(rows.filter((l) => inBrackets(l).some((t) => OLD_TITLES.has(digest(t)))), [], page);
  }
});

test('no file that is published sends anybody to the ISO site', () => {
  const files = spawnSync('git', ['ls-files', 'ROADMAP.md', 'docs', 'plugins', 'site/src', 'scripts/data'], { cwd: fileURLToPath(new URL('../../../', import.meta.url)), encoding: 'utf8', timeout: 20_000 });
  assert.equal(files.status, 0, files.stderr);
  const found = files.stdout.split('\n').filter((f) => /\.(?:md|mdx|json|mjs)$/.test(f) && /\b(?:www|committee)\.iso\.org\b/i.test(read(f)));
  assert.deepEqual(found, []);
});
