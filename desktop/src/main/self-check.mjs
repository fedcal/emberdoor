/**
 * `--self-check`: start hidden, load the real page, look at it, and leave with exit code 0 or 1.
 *
 * The packaged app refuses the debugger that end-to-end tools need, so this is how a package is
 * tested. It answers no question about a project and cannot approve anything.
 */
import { MORE_VIEWS, VIEWS } from '../parts/index.mjs';

const LOOK = `(() => ({
  heading: document.querySelector('h1')?.textContent ?? '',
  views: document.querySelectorAll('nav button[id^=view-]').length,
  language: document.documentElement.lang,
  bridge: Object.keys(window.emberdoor ?? {}),
  node: typeof require + ',' + typeof process,
}))()`;
const BUDGET_MS = 20_000;

export async function selfCheck(contents) {
  const deadline = Date.now() + BUDGET_MS;
  for (;;) {
    const seen = await contents.executeJavaScript(LOOK);
    const good = seen.heading !== '' && seen.views === VIEWS.length + MORE_VIEWS.length && seen.bridge.join() === 'ask,listen' && seen.node === 'undefined,undefined';
    if (good || Date.now() > deadline) return { good, seen };
    await new Promise((resolve) => { setTimeout(resolve, 100); });
  }
}
