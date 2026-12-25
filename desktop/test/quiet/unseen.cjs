'use strict';

/**
 * Whether a window may really be shown, because nobody can see it: UNSEEN_DISPLAY asks for it, and the display is
 * an Xvfb that an `xvfb-run` above this very process has started. So a variable that was left in a person's shell shows
 * nothing on an ordinary desktop. It does show windows where the whole desktop is itself an `xvfb-run` that somebody
 * watches from elsewhere, as a remote one may be: do not set it there. Outside Linux it means nothing.
 */
const { readFileSync } = require('node:fs');

const parentOf = (status) => Number(/^PPid:\s*(\d+)/m.exec(status)[1]);

function isUnseen({ platform = process.platform, env = process.env, pid = process.pid, read = (file) => readFileSync(file, 'utf8') } = {}) {
  if (platform !== 'linux' || env.UNSEEN_DISPLAY !== '1' || env.WAYLAND_DISPLAY) return false;
  const number = /^:(\d+)(?:\.\d+)?$/.exec(env.DISPLAY ?? '')?.[1];
  if (!number) return false;
  try {
    const of = (id, what) => read(`/proc/${id}/${what}`);
    const server = Number(read(`/tmp/.X${number}-lock`));
    if (of(server, 'comm').trim() !== 'Xvfb') return false;
    const starter = parentOf(of(server, 'status'));
    if (of(starter, 'comm').trim() !== 'xvfb-run') return false;
    for (let id = pid; id > 1; id = parentOf(of(id, 'status'))) if (id === starter) return true;
  } catch { /* what cannot be read is not known to be unseen */ }
  return false;
}

module.exports = { isUnseen };
