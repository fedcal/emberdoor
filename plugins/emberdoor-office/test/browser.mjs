/** A hidden browser for the tests of the page. It is the one of emberdoor-dev: no window, no installation. */
import { findBrowser, launch } from '../../emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';

export const browser = findBrowser();
const PAINTED_MS = 1500;
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Opens `url` and resolves to `{ run, until, key, shot, requests, problems, close }`. `run` evaluates in the page. */
export async function openPage(url, { width = 1100, height = 900, motion = 'no-preference', scheme = 'light' } = {}) {
  const { client, close } = await launch(browser);
  const requests = [];
  const problems = [];
  try {
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => client.send(method, params, sessionId);
    client.on(({ method, params }) => {
      if (method === 'Network.requestWillBeSent') requests.push(params.request.url);
      if (method === 'Network.webSocketCreated') requests.push(params.url);
      if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(params.entry.text);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await Promise.all(['Network', 'Runtime', 'Log', 'Page'].map((d) => send(`${d}.enable`)));
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    // A scroll bar takes room on the page and none in the picture, which would then be cut at the right.
    await send('Emulation.setScrollbarsHidden', { hidden: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }, { name: 'prefers-color-scheme', value: scheme }] });
    await send('Page.navigate', { url });
    const run = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const until = async (expression, ms = 10_000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await run(expression).catch(() => false)) return;
        await pause(25);
      }
      throw new Error(`the page never came to: ${expression}\n${problems.join('\n')}`);
    };
    const key = async (name, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code, ...(name === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); };
    /** The whole page in one picture. The window is made as tall as the page first: a mockup out of sight is not painted. */
    const shot = async () => {
      const tall = Math.ceil(await run('document.documentElement.scrollHeight'));
      await send('Emulation.setDeviceMetricsOverride', { width, height: tall, deviceScaleFactor: 1, mobile: width < 600 });
      await pause(PAINTED_MS);
      return picture();
    };
    const picture = async () => Buffer.from((await send('Page.captureScreenshot', {})).data, 'base64');
    return { run, until, key, shot, requests, problems, close };
  } catch (e) { await close(); throw e; }
}
