/**
 * The addresses that the app asked the system to open, which the tests keep in place of opening them. A press
 * reaches the computer's side a moment after the click, so a test waits for the address before it reads it.
 */
const OPENING_MS = 10_000;

/** Waits, in the app, until `ready` says so: what a press asks of the computer's side gets there a moment after it. */
const inApp = (app, ready, wanted) => app.evaluate(async (_electron, [text, count, limit]) => {
  const is = new Function('count', `return ${text}`);
  const end = Date.now() + limit;
  while (!is(count)) {
    if (Date.now() > end) throw new Error(`not reached: ${text} with ${count}; asked to open: ${JSON.stringify(globalThis.opened)}`);
    await new Promise((go) => { setTimeout(go, 20); });
  }
}, [ready, wanted, OPENING_MS]);

export function openings(app) {
  const opened = () => app.evaluate(() => globalThis.opened);
  return {
    opened,
    /** The addresses that `press` had the app open, once there are `count` of them. */
    async opening(press, count = 1) {
      const before = (await opened()).length;
      await press();
      await inApp(app, 'globalThis.opened.length >= count', before + count);
      return (await opened()).slice(before);
    },
    /** The next address asked for stays on its way until the function that this returns is called. */
    async holdOpening() {
      await app.evaluate(({ shell }) => {
        const usual = shell.openExternal;
        globalThis.release = null;
        shell.openExternal = async (url) => {
          shell.openExternal = usual;
          const held = new Promise((go) => { globalThis.release = go; });
          await usual(url);
          await held;
        };
      });
      return async () => {
        await inApp(app, 'globalThis.release !== null', 0);
        await app.evaluate(() => globalThis.release());
      };
    },
  };
}
