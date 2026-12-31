/**
 * What this computer knows of the answers to an analysis, against what the platform has now. Pure.
 *
 *   comparedWith({ here, there })   `{ state, lost, last }`. Both sides are `{ tip, main }`: the branch of the analysis and the main one, each
 *             `{ files, document }` or null when there is no such branch. The tip is read when it is there, and else the main one. `files` are
 *             those of the folder, `{ number, id, text }` in the order of their numbers, and `document` is empty without an analysis.
 *             `state` is 'ok', `gone` when `lost` is not empty, or `analysis-gone` when what is read there has no analysis left.
 *             `last` is the highest number that either branch has there, or that this computer knows
 *
 * **Only what takes away is missed: a withdrawal, a no, and what cannot be read, which may be one of them.** Each has to stand there after
 * every yes that it came after here, because the last answer is the one that counts. A yes that was lost is not missed. It is never written
 * again either, so no loss, no new number and no other computer can make an old yes count: a new one is asked for instead.
 */
import { approvalIn } from './rules.mjs';

const EMPTY = Object.freeze({ files: Object.freeze([]), document: '' });

/** A file in no good form that says yes of itself takes nothing away: `standing` in may-approve.mjs reads it in the same way. */
function kindOf({ approval, problems }) {
  if (approval?.answer === 'yes') return 'yes';
  return approval && problems.length === 0 ? 'ends' : 'unclear';
}

/** What has no number for its name is no answer. */
const answersOf = ({ files }) => files.filter(({ number }) => number !== null).map((file) => {
  const read = file.text === null ? { approval: null, problems: [] } : approvalIn(file.text, { now: Infinity });
  return { ...file, approval: read.approval, kind: kindOf(read) };
});

/** The same bytes. Those of a link, or of a file that is too long, are not read as an answer, so they are no other one's. */
const isSame = (one) => (other) => one.id === other.id && (one.text === null) === (other.text === null);

const ABOUT = ['kind', 'id', 'version', 'document'];
/** An answer says by itself which yes it ended, also when this computer has not seen that one before it: that of the same person to the same text, given no later. */
const saysItEnds = (end, { approval: yes }) => end.kind === 'ends' && ABOUT.every((name) => yes.subject?.[name] === end.approval.subject[name])
  && yes.by?.provider === end.approval.by.provider && yes.by?.accountId === end.approval.by.accountId && Date.parse(yes.at) <= Date.parse(end.approval.at);

/** Those of `known` that `now` does not have after each yes that they ended. */
const lostIn = (known, now) => known.filter((end, i) => {
  if (end.kind === 'yes') return false;
  const before = known.slice(0, i).filter(({ kind }) => kind === 'yes');
  const isEnded = (one) => one.kind === 'yes' && (before.some(isSame(one)) || saysItEnds(end, one));
  const at = now.findLastIndex(isSame(end));
  return at < 0 || now.findLastIndex(isEnded) > at;
});

export function comparedWith({ here, there }) {
  const [known, now] = [here.tip ?? here.main ?? EMPTY, there.tip ?? there.main ?? EMPTY];
  const answers = answersOf(now);
  // The main branch counts too when it is not the one that is read: what somebody merged there is known, and the branch can have been sent again without it.
  const lost = [here.tip, here.main, there.main, now].filter(Boolean).flatMap((one) => lostIn(answersOf(one), answers));
  const once = lost.filter((one, i) => lost.findIndex(isSame(one)) === i);
  // Also the numbers that this computer knows: an answer written again under one of them would push an old yes past it in a join.
  const last = Math.max(0, ...[now, there.main ?? EMPTY, known, here.main ?? EMPTY].flatMap(({ files }) => files.map(({ number }) => number ?? 0)));
  // The note of the branch can be all that is left of an analysis, so it is not taken away with it.
  const isLeftHere = Boolean(here.tip) && known.document !== '';
  if (now.document === '' && (once.length > 0 || isLeftHere)) return { state: 'analysis-gone', lost: once, last };
  return { state: once.length > 0 ? 'gone' : 'ok', lost: once, last };
}
