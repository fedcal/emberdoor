/**
 * Test-only preload (`node --import <this file> <hook>`): makes a hook crash right after it has
 * read its payload, so `test/hook-failure-policy.test.mjs` can prove what each hook's crash does.
 *
 * Every hook reads `cwd` off its payload first. The test sends a payload WITHOUT that field, and
 * this file answers the lookup on the prototype by throwing: a TypeError from inside the hook's
 * own top-level code, which is what a defect in a hook looks like. The setter keeps ordinary
 * assignments (`options.cwd = dir`) working, so nothing else in the process is disturbed.
 *
 * Never loaded outside the test suite: nothing in hooks.json, the CLI or the installer names it.
 */
Object.defineProperty(Object.prototype, 'cwd', {
  configurable: true,
  get() { throw new TypeError('induced crash (test fixture)'); },
  set(value) { Object.defineProperty(this, 'cwd', { value, writable: true, enumerable: true, configurable: true }); },
});
