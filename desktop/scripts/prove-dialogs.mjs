/**
 * The questions that the finished app asks before it writes and before it takes a decision, word for word in each language:
 * beside the window the package carries only these texts (scripts/slim.mjs). "Cancel" is the first button and the one
 * that Enter and Escape press; it writes nothing and decides nothing. What the page shows as the difference is all there.
 */
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../src/core/delivery-file.mjs';

const CANCEL = 0;
const WORDS = {
  en: {
    write: ['Change the delivery file of questions?', 'Lines added: 1. Lines taken out: 1.\n\nWhat changes:\ntenant', 'Cancel', 'Write'],
    approve: ['Approve version 1.8.0 for production?', 'Note my approval'],
    reject: ['Reject version 1.8.0 for production?', 'Note my rejection'],
    decision: (person) => `Demo: invented data. Nothing is deployed.\n\nFrom acceptance to production.\nTasks: PAY-41.\nRequested by Dario Conti.\nNoted as ${person}.\n\nNot enforced: no platform holds this release.`,
  },
  it: {
    write: ['Cambiare il file di consegna di questions?', 'Righe aggiunte: 1. Righe tolte: 1.\n\nChe cosa cambia:\ntenant', 'Annulla', 'Scrivi'],
    approve: ['Approvare la versione 1.8.0 per production?', 'Annota la mia approvazione'],
    reject: ['Rifiutare la versione 1.8.0 per production?', 'Annota il mio rifiuto'],
    decision: (person) => `Demo: dati inventati. Non viene pubblicato nulla.\n\nDa acceptance a production.\nAttività: PAY-41.\nRichiesta da Dario Conti.\nAnnotata come ${person}.\n\nNon vincolante: nessuna piattaforma trattiene questo rilascio.`,
  },
};

const question = (title, detail, buttons) => ({ type: 'warning', title, message: title, detail, buttons, defaultId: CANCEL, cancelId: CANCEL, noLink: true });

export async function proveDialogs(s) {
  const { page } = s;
  const hand = await readFile(new URL('../test/delivery.hand.jsonc', import.meta.url), 'utf8');
  const project = path.join(s.home, 'questions');
  const file = path.join(project, DELIVERY_FILE);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, hand);
  await s.chooseFolder(project);
  await s.answerDialogs(CANCEL);
  const view = (name) => page.locator(`#view-${name}`).click();
  // From Home: the menu has a project button only in some widths, and the window is no wider than the screen.
  await view('project');
  if (await page.locator('#close-example').count() > 0) await page.locator('#close-example').click();
  await page.locator('#choose').click();
  await page.getByText(project).first().waitFor();

  for (const [language, words] of Object.entries(WORDS)) {
    await view('settings');
    await page.locator(`#language-${language}`).click();
    await page.locator(`html[lang=${language}]`).waitFor();

    await view('config');
    // The decisions are in the example, and while it is open Configuration changes nothing.
    if (await page.locator('#open-own').count() > 0) await page.locator('#open-own').click();
    await page.locator('#tenant').fill('cards');
    await page.locator('#review-form').click();
    await page.locator('#write-form').waitFor();
    for (const [kind, line] of [['removed', '"tenant": "payments",'], ['added', '"tenant": "cards",']]) {
      const lines = (await page.locator(`[data-block=${kind}]`).innerText()).split('\n').map((one) => one.trim());
      assert.ok(lines.includes(line), `${language}: the lines ${kind} are not whole: ${JSON.stringify(lines)}`);
    }
    await page.locator('#write-form').click();
    const [title, size, cancel, write] = words.write;
    const asked = await until(s, title);
    assert.deepEqual(asked, question(title, `${file}\n\n${size}`, [cancel, write]));
    await idle(page);
    assert.equal(await readFile(file, 'utf8'), hand, `${language}: "${cancel}" leaves every byte`);
    assert.deepEqual(await readdir(path.dirname(file)), [path.basename(file)], 'and nothing beside the file');
    await page.locator('#close-review').click();

    await view('approvals');
    if (await page.locator('#example').count() === 0) await page.locator('#open-example').click();
    for (const decision of ['approve', 'reject']) {
      await page.locator(`[data-promotion=promo-3] [data-decision=${decision}]`).click();
      assert.deepEqual(await until(s, words[decision][0]), question(words[decision][0], words.decision('Bianca Neri'), [cancel, words[decision][1]]));
      await idle(page);
      assert.equal(await page.locator('[data-promotion=promo-3]').getAttribute('data-status'), 'waiting', `${language}: "${cancel}" decides nothing`);
    }
  }
}

/** Until nothing that the page asked for is going on: the question is out before the answer is back, and a press made meanwhile is told to wait. */
const idle = (page) => page.locator('#page:not([aria-busy="true"])').waitFor();

/** What was asked, once it is the question with this title. */
async function until(s, title) {
  for (let i = 0; i < 100; i += 1) {
    const asked = await s.asked();
    if (asked?.title === title) return asked;
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  }
  throw new Error(`the app did not ask "${title}", but ${JSON.stringify(await s.asked())}`);
}
