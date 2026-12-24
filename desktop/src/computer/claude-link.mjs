import path from 'node:path';

// Control characters and the ones that change the direction of text: the documented link refuses them.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

/**
 * The documented link that opens the person's own Claude Code in a folder, in their own terminal
 * (https://code.claude.com/docs/en/deep-links, read 2026-12-24). It carries no prompt. Returns null
 * for a folder the link cannot name: a relative path, a network path, or one with hidden characters.
 */
export function claudeLink(project, platform) {
  const { isAbsolute } = platform === 'win32' ? path.win32 : path.posix;
  if (!isAbsolute(project) || /^[\\/]{2}/.test(project) || HIDDEN.test(project) || project.split(/[\\/]/).includes('..')) return null;
  return `claude-cli://open?cwd=${encodeURIComponent(project)}`;
}
