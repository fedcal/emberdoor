/**
 * The app never ends without it being said. A file is there while the app runs and is taken away when it closes in the
 * usual way: one that is found at the start is what the run before left. A crash of the program itself runs no code of
 * ours, so only that file can tell. What is known of an end is written into it at once, without waiting.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

export function createEnding(file) {
  let news = false;
  const attempt = (work) => { try { return work(); } catch { return null; } };
  return Object.freeze({
    /** Null, or `{ reason }` of a run that did not close: then there is also news for the page, once. */
    begun() {
      const left = attempt(() => readFileSync(file, 'utf8'));
      attempt(() => writeFileSync(file, ''));
      if (left === null) return null;
      news = true;
      return { reason: left.trim() || 'not-closed' };
    },
    because(reason) { attempt(() => writeFileSync(file, reason)); },
    closed() { attempt(() => rmSync(file, { force: true })); },
    takeNews() { const had = news; news = false; return had; },
  });
}

/** Writes one line for each way out, with no path and no text of an error: a message can hold the name of a project. */
export function watchEnding({ ending, app, process, say }) {
  app.on('child-process-gone', (_event, { type, reason, exitCode }) => {
    say(`app: a process of the app ended: ${type} ${reason} ${exitCode}`);
  });
  // The monitor changes nothing of what happens next.
  process.on('uncaughtExceptionMonitor', (error) => {
    say(`app: an error nobody caught: ${error?.name}: ${error?.code ?? 'no code'}`);
    ending.because('error');
  });
  app.on('quit', (_event, code) => {
    say(`app: ends with code ${code}`);
    if (code === 0) ending.closed();
    else ending.because(`exit-${code}`);
  });
}
