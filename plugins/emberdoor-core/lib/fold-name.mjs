/**
 * When are two names the same file? (ROADMAP M95.) The one comparison every rule about Emberdoor's own
 * files uses, so that no two of them can disagree.
 *
 * A file system may open a file under a name that differs from the one asked for: by letter case,
 * by a letter with the same capital, by a ligature, by how an accent is composed, or by a character
 * it leaves out. foldName() maps all of these to one spelling. It folds more than any single file
 * system does, on purpose: it decides what to protect, and a name that only one volume treats as
 * the same is still protected on every machine. Where the file exists, callers also compare
 * device and inode, which is the file system's own answer.
 *
 * Pure functions over strings. Node standard library only.
 */

// Left out of names by HFS+ (the list git uses for the same purpose), and other invisible ones.
const LEFT_OUT = /[\u00ad\u034f\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u206a-\u206f\ufe00-\ufe0f\ufeff]/g;
const ASCII = /^[\0-\x7f]*$/;

/** `name` in the one spelling all its equivalent names share. For comparing, never for opening a file. */
export function foldName(name) {
  const s = String(name);
  if (ASCII.test(s)) return s.toLowerCase();
  // Twice: the capital of a letter can itself have another small letter.
  const once = (t) => t.toUpperCase().toLowerCase();
  return once(once(s.normalize('NFD').replace(LEFT_OUT, ''))).normalize('NFD').replace(/\u03c2/g, '\u03c3');
}

/**
 * Text in which each character that folds to plain letters is replaced by them, and the rest is
 * left alone: a command or a pattern keeps its quotes and operators, and a name spelled with
 * look-alike letters becomes the name it opens. The text itself when there is none.
 */
export function plainLetters(text) {
  const s = String(text);
  if (ASCII.test(s)) return s;
  return s.replace(/[^\0-\x7f]/gu, (ch) => { const f = foldName(ch); return ASCII.test(f) ? f : ch; });
}
