/**
 * Waits until `ready` says so, and gives up with the name of what it waited for. A bare `while (!ready())` waits for
 * ever when the thing never happens, and `--test-timeout` ends such a test without a word of what was missing.
 */
export async function until(what, ready, within = 20_000) {
  const end = Date.now() + within;
  while (!ready()) {
    if (Date.now() > end) throw new Error(`waited ${within / 1000} s for this, and it did not happen: ${what}`);
    await new Promise((resolve) => { setTimeout(resolve, 5); });
  }
}
