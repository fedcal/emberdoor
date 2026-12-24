/**
 * What the app does when the page ends by itself, for want of memory or because of a defect: it opens the start page
 * again, and the page says that it happened. When that goes on, `giveUp` says so and closes the app.
 */
const MOST = 3;
const WITHIN_MS = 60_000;

export function createRecovery({ reload, giveUp, now = () => performance.now() }) {
  let times = [];
  let news = false;
  return Object.freeze({
    /** `details` is what the system says of a page that has ended. */
    ended({ reason }) {
      if (reason === 'clean-exit') return;
      const at = now();
      times = [...times.filter((time) => at - time < WITHIN_MS), at];
      if (times.length > MOST) { giveUp(); return; }
      news = true;
      reload();
    },
    /** True once after each time, for the page that was opened again. */
    takeNews() { const had = news; news = false; return had; },
  });
}
