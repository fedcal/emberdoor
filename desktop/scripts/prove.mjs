#!/usr/bin/env node
/**
 * Uses the built app as a person would, takes a picture of each screen, and checks what it left.
 * Exit 0: all well. 1: something is wrong. 2: could not measure.
 *
 * The finished program refuses debuggers, on purpose, so nothing can drive it. It is started and
 * closed as it is (`--self-check`); then the same app.asar, byte for byte, is driven with the Electron
 * it was built from. Home, data and project are temporary, and only that one process is ever stopped.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { outputDirectory, programIn, resourcesDirectory, startPackage } from './package.mjs';
import { filesHolding } from './search-files.mjs';

const PICTURES = fileURLToPath(new URL('../out/proof/', import.meta.url));
const ARCHIVE = path.join(resourcesDirectory(), 'app.asar');
const WINDOWS = process.platform === 'win32';
const SELF_CHECK_MS = 60_000;
const STEP_MS = 15_000;
const DOCTOR_MS = 70_000;
/** The shape of a token, invented here and put together so that no scanner mistakes this file for a leak. */
const CANARY = ['ghp', 'Pr00fPr00fPr00fPr00fPr00fPr00fPr00fPr00f'].join('_');

class CannotMeasure extends Error {}
const say = (word, text) => console.log(`${word.padEnd(5)}${text}`);

function report(problems, what, found) {
  if (found.length > 0) problems.push(what);
  say(found.length > 0 ? 'FAIL' : 'ok', `${what}: ${found.length}${found.length > 0 ? ` (${found.slice(0, 3).join(' | ')})` : ''}`);
}

async function startAndClose() {
  if (!existsSync(programIn(outputDirectory())) || !existsSync(ARCHIVE)) throw new CannotMeasure('there is no built app: run `npm run package`');
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) throw new CannotMeasure('there is no display: use xvfb-run');
  const code = await startPackage(['--self-check'], { budgetMs: SELF_CHECK_MS });
  if (typeof code === 'string') throw new CannotMeasure(`the built app could not be started: ${code}`);
  assert.equal(code, 0, 'the finished app starts, shows its page and closes');
  say('ok', 'the finished app starts, shows its page and closes by itself');
}

/** Collects what must not happen, and first proves that it would be seen. */
async function watch(s) {
  const seen = { errors: [], requests: [] };
  s.page.on('console', (m) => { if (m.type() === 'error') seen.errors.push(m.text()); });
  s.page.on('pageerror', (e) => seen.errors.push(e.message));
  s.page.on('request', (r) => { if (!r.url().startsWith('app://desktop/')) seen.requests.push(r.url()); });
  await s.app.evaluate(({ session, shell }) => {
    globalThis.stopped = [];
    globalThis.opened = [];
    session.defaultSession.webRequest.onErrorOccurred(({ url }) => { globalThis.stopped.push(url); });
    shell.openExternal = async (url) => { globalThis.opened.push(url); };
  });
  const stopped = () => s.app.evaluate(() => globalThis.stopped);

  const planted = path.join(s.home, 'planted.txt');
  await writeFile(planted, CANARY);
  await s.script("console.error('planted'); fetch('https://planted.invalid/').catch(() => 0)");
  await s.app.evaluate(({ session }) => session.defaultSession.fetch('https://planted.invalid/').then(() => 0, () => 0));
  await new Promise((resolve) => { setTimeout(resolve, 300); });
  const { holding } = await filesHolding(s.home, CANARY);
  if (seen.errors.length < 2 || (await stopped()).length === 0 || holding.length !== 1) {
    throw new CannotMeasure(`a planted problem was not seen (errors ${seen.errors.length}, requests ${(await stopped()).length}, files ${holding.length})`);
  }
  await rm(planted);
  seen.errors.length = 0;
  seen.requests.length = 0;
  await s.app.evaluate(() => { globalThis.stopped.length = 0; });
  say('ok', 'a planted error, a planted request and a planted secret were all seen');
  return { errors: () => seen.errors, requests: async () => [...seen.requests, ...await stopped()], opened: () => s.app.evaluate(() => globalThis.opened) };
}

/** The screens, in the order a person meets them. Each has a picture, taken after its check. */
function screens(s, watched) {
  const { page } = s;
  const view = (name) => page.locator(`#view-${name}`).click();
  const field = (name) => page.locator(`[id="${name}"]`);
  return [
    ['open', async () => { await page.locator('#choose').waitFor(); }],
    ['project', async () => {
      await s.chooseFolder(s.project);
      await page.locator('#choose').click();
      await page.locator('[data-program=claude][data-state=found]').waitFor();
    }],
    ['checks', async () => {
      await page.locator('#run-doctor').click();
      await page.locator('#doctor-result').waitFor({ timeout: DOCTOR_MS });
      const verdict = await page.locator('#doctor-result').getAttribute('data-verdict');
      assert.equal(verdict, WINDOWS ? 'not-run' : 'failed', 'an empty project does not pass');
    }],
    ['connect', async () => {
      await view('connect');
      assert.equal(await page.locator('[data-connection=connected]').count(), 0, 'nothing is connected in an empty project');
      await page.locator('#toggle-emberdoor').click();
      await page.locator('#guide-emberdoor [data-part=steps]').waitFor();
      await page.locator('[id^=link-emberdoor-]').first().click();
      assert.match((await watched.opened()).at(-1), /^https:\/\//);
    }],
    ['form-refused', async () => {
      await view('config');
      await field('tenant.name').fill('Payments');
      await field('tenant.id').fill('payments');
      await field('tools.repository.credential').fill(CANARY);
      await page.locator('#save').click();
      await page.locator('#config-errors').waitFor();
    }, () => [field('tools.repository.credential')]],
    ['form-saved', async () => {
      await field('tools.repository.credential').fill('env:GITHUB_TOKEN');
      await page.locator('#save').click();
      await page.locator('#config-errors').waitFor({ state: 'detached' });
      assert.equal((await s.script("window.emberdoor.ask('config.load')")).data.state, 'saved');
    }],
    ['approvals', async () => {
      await view('approvals');
      assert.equal(await page.locator('article .demo').count(), await page.locator('article').count(), 'each card says demo');
    }],
    ['approval-refused', async () => {
      assert.equal(await page.locator('[data-promotion=promo-4] [data-decision=approve]').isDisabled(), true);
      assert.deepEqual((await s.script("window.emberdoor.ask('cycle.ask', { id: 'promo-4', decision: 'approve' })")).data, { outcome: 'refused', reason: 'blocked' });
      await s.answerDialogs(0);
      await page.locator('[data-promotion=promo-3] [data-decision=approve]').click();
      await page.getByText('Nothing was decided.', { exact: true }).waitFor();
      assert.equal(await page.locator('[data-status=waiting]').count(), 3, 'all of them still wait');
    }],
    ['approval-on-platform', async () => {
      await page.locator('[data-promotion=promo-5] [data-open-platform]').click();
      await page.getByText('Nothing was decided here.').waitFor();
      assert.equal((await watched.opened()).at(-1), 'https://example.com/invented-release');
      assert.equal(await page.locator('[data-status=waiting]').count(), 3, 'opening the page decides nothing');
    }],
  ];
}

async function useTheApp(problems) {
  const { launch } = await import('../test/e2e/launch.mjs').catch((error) => { throw new CannotMeasure(`the test tools are not installed: ${error.message}`); });
  const s = await launch({ code: ARCHIVE }).catch((error) => { throw new CannotMeasure(`the app could not be driven: ${error.message.split('\n')[0]}`); });
  try {
    s.page.setDefaultTimeout(STEP_MS);
    const watched = await watch(s);
    for (const [i, [name, use, hidden = () => []]] of screens(s, watched).entries()) {
      try {
        await use();
        say('ok', name);
      } catch (error) {
        problems.push(name);
        say('FAIL', `${name}: ${error.message.split('\n')[0]}`);
      }
      await s.page.screenshot({ path: path.join(PICTURES, `${String(i + 1).padStart(2, '0')}-${name}.png`), fullPage: true, mask: hidden() });
    }
    report(problems, 'errors in the console', watched.errors());
    report(problems, 'requests outside the app', await watched.requests());
  } finally {
    const took = await s.stop();
    if (took === null) problems.push('closing');
    say(took === null ? 'FAIL' : 'ok', took === null ? 'the app had to be stopped' : `the app closed when asked, in ${(took / 1000).toFixed(1)} s`);
    // After closing, because a browser engine writes files while it shuts down.
    const { searched, holding } = await filesHolding(s.home, CANARY);
    report(problems, `the refused secret, in the ${searched} files it left`, holding.map((f) => path.relative(s.home, f)));
    await s.remove();
    if (existsSync(s.home)) problems.push('the temporary home was not removed');
  }
}

const problems = [];
try {
  await rm(PICTURES, { recursive: true, force: true });
  await mkdir(PICTURES, { recursive: true });
  await startAndClose();
  await useTheApp(problems);
  console.log(`\n${(await readdir(PICTURES)).length} pictures in ${PICTURES}\n${problems.length === 0 ? 'all well' : `wrong: ${problems.join(', ')}`} (${process.platform} ${process.arch})`);
  process.exitCode = problems.length === 0 ? 0 : 1;
} catch (error) {
  const unmeasured = error instanceof CannotMeasure;
  console.error(`${unmeasured ? 'could not measure' : 'wrong'}: ${error.message}`);
  process.exitCode = unmeasured ? 2 : 1;
}
