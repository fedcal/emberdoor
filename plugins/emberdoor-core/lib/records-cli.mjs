/**
 * `records seal | check | anchor | sign` over lib/record-chain.mjs.
 *
 * Exit: 0 every link holds and every sealed record is as it was; 1 something does not hold, and the
 * first place is named; 2 it could not be measured (no chain, unreadable, a sealed file that is not
 * on this computer, a bad argument). As for registers, 1 wins over 2 and the findings are still printed.
 * `seal` still adds links when a sealed file is not on this computer, and answers 2.
 */
import fs from 'node:fs';
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { verify, seal, anchorOf, checkAnchor, checkCommittedAnchor, chainRel, LIMIT } from './record-chain.mjs';
import { checkSignature, signHead } from './record-signature.mjs';
import { visibleLine } from './printable.mjs';

const USAGE = `usage: emberdoor records seal [--include <file>]... [--accept-changed]
       emberdoor records check [--include <file>]... [--anchor <n:hash>] [--anchor-commit <rev>]
                             [--signature <file> --public-key <file>]
       emberdoor records anchor
       emberdoor records sign --private-key <file outside the project> --out <file>`;

const VALUED = new Set(['--include', '--anchor', '--anchor-commit', '--signature', '--public-key', '--private-key', '--out']);
const ALLOWED = {
  seal: ['--include', '--accept-changed'],
  check: ['--include', '--anchor', '--anchor-commit', '--signature', '--public-key'],
  anchor: [],
  sign: ['--private-key', '--out'],
};

function parse(sub, args, root) {
  const options = { include: [] };
  for (let i = 0; i < args.length; i += 1) {
    const flag = args[i];
    if (!ALLOWED[sub].includes(flag)) return { wrong: `unknown option ${flag}` };
    if (!VALUED.has(flag)) { options.acceptChanged = true; continue; }
    const value = args[++i];
    if (value === undefined || value === '' || value.startsWith('--')) return { wrong: `${flag} takes a value` };
    if (flag === '--include') {
      const rel = path.relative(root, path.resolve(root, value)).split(path.sep).join('/');
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || foldName(rel) === foldName(chainRel(root))) return { wrong: `--include takes a file inside the project, not ${value}` };
      options.include.push(rel);
    } else {
      const key = flag.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase());
      if (key in options) return { wrong: `${flag} is given twice` };
      options[key] = value;
    }
  }
  return { options };
}

const printable = (text) => String(text).replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '?');
const where = (b) => `${printable(b.path)}${b.line ? ` line ${b.line}` : ''}`;
const times = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function printState(state, out) {
  for (const [i, b] of state.breaks.entries()) {
    out(`${i ? 'ALSO   ' : 'BREAKS '} ${b.seq ? `at link ${b.seq}: ` : ''}${where(b)}: ${printable(b.why)}`);
  }
  for (const u of [...state.unreadable, ...(state.away ?? [])]) out(`UNREAD  ${printable(u.path)}: ${printable(u.why)}`);
  for (const u of state.uncovered ?? []) {
    const rows = u.from ? ` rows ${u.from}-${u.to}` : '';
    out(`not covered  ${printable(u.path)}${rows}${u.unterminated ? ' (the last row is not terminated yet)' : ''}`);
  }
}

function check(root, options, out) {
  const state = verify(root, { include: options.include });
  printState(state, out);
  let broken = state.breaks.length > 0;
  let unmeasured = state.unreadable.length > 0 || state.away.length > 0;
  const outside = [];
  if (options.anchor !== undefined) outside.push(['anchor', checkAnchor(state.links, options.anchor)]);
  if (options.anchorCommit !== undefined) outside.push([`chain committed at ${options.anchorCommit}`, checkCommittedAnchor(root, options.anchorCommit)]);
  if (options.signature !== undefined || options.publicKey !== undefined) {
    outside.push(['signature', options.signature && options.publicKey
      ? checkSignature(state.links, { signatureFile: options.signature, publicKeyFile: options.publicKey, root })
      : { status: 'unreadable', why: '--signature and --public-key go together' }]);
  }
  for (const [name, r] of outside) {
    if (r.warning) out(`WARNING ${printable(r.warning)}`);
    if (r.status === 'ok') out(`${printable(name)}: holds up to link ${r.seq}; it says nothing about later links`);
    else out(`${r.status === 'mismatch' ? 'BREAKS ' : 'UNREAD '} ${printable(name)}: ${printable(r.why)}`);
    broken ||= r.status === 'mismatch';
    unmeasured ||= r.status === 'unreadable';
  }
  if (!state.exists || (!state.links.length && !broken)) {
    const unread = state.unreadable.some((u) => u.path === chainRel(root));
    const what = !state.exists ? `there is no chain (${chainRel(root)})` : unread ? 'the chain could not be read' : 'the chain is empty';
    // With anything unread, `seal` refuses: do not send the person there.
    const next = state.unreadable.length ? '' : ' `emberdoor records seal` starts one.';
    out(`${broken ? '' : 'could not measure: '}${what}, so nothing here is covered.${next}`);
    unmeasured ||= !broken;
  } else {
    const head = anchorOf(state.links);
    out(`${times(state.links.length, 'link')}; as sealed: ${times(state.covered.rows, 'row')}, ${times(state.covered.files, 'file')}. Last good link ${head ?? 'none'}`);
  }
  out(LIMIT);
  if (!outside.length) out('No anchor was given. Keep the line `emberdoor records anchor` prints, or the id of a commit that holds the chain, somewhere else, then pass --anchor or --anchor-commit.');
  return broken ? 1 : unmeasured ? 2 : 0;
}

/** How many records a seal left out, and why. */
function printLeftOut({ leftOut = [] }, out) {
  if (!leftOut.length) return;
  const ignored = leftOut.filter((u) => u.ignored).length;
  const why = [ignored && `${ignored} ignored by git`, leftOut.length - ignored && `${leftOut.length - ignored} not added to git yet`];
  out(`Left out ${times(leftOut.length, 'record')} that git does not track: ${why.filter(Boolean).join(', ')}. \`git add\` what every copy of the project should hold, or name a file with --include.`);
}

function sealCommand(root, options, out, errOut) {
  const r = seal(root, options);
  if (r.status === 'busy') { errOut(`could not measure: another seal holds ${printable(r.state.lock)}. If none is running, remove that file.`); return 2; }
  if (r.status !== 'sealed') {
    printState(r.state, out);
    out(`Nothing was sealed.${r.status === 'broken' && r.state.breaks.every((b) => b.file)
      ? ' If you made or expect those file changes, run `emberdoor records seal --accept-changed`; the earlier digests stay in the chain.' : ''}`);
    return r.status === 'broken' ? 1 : 2;
  }
  const links = [...r.state.links, ...r.added];
  printLeftOut(r.state, out);
  if (!links.length) { errOut('could not measure: there is no record to seal. A record that git tracks is taken (action ledger, decisions, approvals, receipts); --include names any file.'); return 2; }
  for (const u of r.state.away ?? []) out(`UNREAD  ${printable(u.path)}: ${printable(u.why)}`);
  for (const b of r.state.breaks) out(`accepted  ${where(b)}: ${printable(b.why)}`);
  out(`Sealed ${times(r.added.length, 'new link')}; ${times(links.length, 'link')} in ${chainRel(root)}.`);
  out(`Anchor: ${anchorOf(links)}`);
  if (!r.state.away?.length) return 0;
  errOut('could not measure: a sealed file is not on this computer, so not every sealed record was checked.');
  return 2;
}

/** Signs the last link of a chain that holds. The key is read, used and forgotten. */
function signCommand(root, links, options, out, errOut) {
  const { statement, why } = signHead(links, { privateKeyFile: options.privateKey, root });
  if (!statement) { errOut(`could not sign: ${why}.`); return 2; }
  fs.writeFileSync(path.resolve(options.out), `${JSON.stringify(statement)}\n`);
  out(`Signed link ${statement.seq} and every link before it. Statement: ${printable(options.out)}`);
  out('Rows added later are not covered: seal and sign again. `emberdoor records check --signature <file> --public-key <file>` checks it.');
  return 0;
}

export function recordsCommand(args, { root, out = console.log, errOut = console.error }) {
  const [sub, ...rest] = args;
  if (!Object.hasOwn(ALLOWED, sub ?? '')) { errOut(USAGE); return 2; }
  const { options, wrong } = parse(sub, rest, root);
  if (wrong) { errOut(`${visibleLine(wrong)}\n${USAGE}`); return 2; }
  try {
    if (sub === 'seal') return sealCommand(root, options, out, errOut);
    if (sub === 'check') return check(root, options, out);
    if (sub === 'sign' && !(options.privateKey && options.out)) { errOut(`sign takes --private-key and --out\n${USAGE}`); return 2; }
    const state = verify(root);
    const unmeasured = state.unreadable.length + state.away.length;
    if (state.breaks.length || unmeasured || !state.links.length) {
      printState(state, out);
      errOut('could not measure: there is no chain that holds to take an anchor from or to sign.');
      return state.breaks.length ? 1 : 2;
    }
    if (sub === 'sign') return signCommand(root, state.links, options, out, errOut);
    out(anchorOf(state.links));
    return 0;
  } catch (err) {
    errOut(`could not measure: ${printable(err.code || err.message)}`);
    return 2;
  }
}
