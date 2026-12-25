// An invented analysis that has everything, and what it looks like when something lacks. Read by task-playbooks.test.mjs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROWS = [
  '| `code` | `yes` | C1, C2; `src/bookings/move.py` | `python` |',
  '| `customer-data` | `yes` | Risks | |',
  '| `new-personal-data` | `no` | What changes: no new field is kept | |',
  '| `access` | `no` | `src/bookings/access.py` | |',
];

export const ANALYSIS_EN = `# PRE-70

> Depth: full. Read at commit \`${'a'.repeat(40)}\`.

## Goal

A customer moves a booking without calling the shop.

## What a person will be able to do

Choose another free time for a booking.

## What changes

The page of a booking gets one button.

### What this task touches

<!-- emberdoor:touches -->
| Area | Answer | Where | Made with |
|---|---|---|---|
${ROWS.join('\n')}

## Files that change

- \`src/bookings/move.py\`, line 12

## Alternatives set aside

Cancelling and booking again: the place could be lost in between.

## Risks

Somebody could move the booking of another customer.

## Outside this task

Moving a booking to another shop.

## Planned proofs

| It is done when | Proof of the code | Proof in the product |
|---|---|---|
| **C1.** a free time can be chosen | \`test_move_to_free_time\` | Move a booking to tomorrow |
| **C2.** a time that was taken meanwhile is refused | \`test_move_to_taken_time\` | None: two people at once cannot be tried by hand |

## Documents to update

\`docs/bookings.md\`

## Estimate

Between 1 and 3 days, from two changes of the same size.

## Questions

- [x] May a booking be moved on the same day? Yes, up to 2 hours before.

## What is not known

Nothing was left unread.
`;

export const withTouches = (row) => ANALYSIS_EN.replace(ROWS.at(-1), `${ROWS.at(-1)}\n${row}`);
const part = (title, text) => ANALYSIS_EN.replace(new RegExp(`(## ${title}\\n\\n)[^]*?(?=\\n## |$)`), `$1${text}\n`);

/** `[what, document, what the check says]` */
export const BROKEN = [
  ['a part with only a comment', part('Risks', '<!-- somebody will -->'), ['section:risks']],
  ['a part that somebody means to write', part('Risks', 'TODO'), ['section:risks']],
  ['a part that is not there', ANALYSIS_EN.replace('## Estimate', '### Estimate'), ['section:estimate']],
  ['a part that is there twice', `${ANALYSIS_EN}\n## Goal\n\nAnother one.\n`, ['section-twice:goal']],
  ['a part whose heading is in a block of code', ANALYSIS_EN.replace('## Estimate', '```\n## Estimate\n```'), ['section:estimate']],
  ['a part with only the names of columns', part('Risks', '| Risk | Why |\n|---|---|'), ['section:risks']],
  ['a condition without a number', ANALYSIS_EN.replace('**C2.** a time', 'a time'), ['no-number:2']],
  ['a number that is there twice', ANALYSIS_EN.replace('**C2.** a time', '**C1.** a time'), ['number-twice:C1']],
  ['a proof that only says none', ANALYSIS_EN.replace('None: two people at once cannot be tried by hand', 'None'), ['product-proof:C2']],
  ['no condition', part('Planned proofs', 'We will see.'), ['no-conditions:']],
  ['a question without an answer', ANALYSIS_EN.replace('- [x] May', '- [ ] May'), ['open-question:1']],
  ['a question outside the list', part('Questions', 'Which shop?'), ['open-question:1']],
];

/* ------------------------------------------------------------------ an invented project, in git */

export const digestOf = (text) => `sha256:${createHash('sha256').update(text).digest('hex')}`;
const [ADA, BO] = ['583231', '9919'].map((accountId) => ({ provider: 'github', accountId }));
export const PEOPLE = { ADA, BO };

/** The rules of a group in which only Bo approves. */
export const GROUP = { schema: 'task-rules.v1', members: [ADA, BO], approvers: { analysis: [BO] } };
export const answerOf = (text, more = {}, subject = {}) => ({
  schema: 'approval.v1', subject: { kind: 'analysis', id: 'PRE-70', version: 1, document: digestOf(text), task: digestOf('the text of the task'), ...subject },
  answer: 'yes', by: BO, ownWork: false, at: '2026-12-25T09:30:00Z', enforcement: 'stated', ...more,
});
export const choiceOf = (text, changes, more = {}) => ({ schema: 'task-team.v1', task: 'PRE-70', analysis: digestOf(text), changes: changes.map((one) => ({ by: ADA, at: '2026-12-25T09:40:00Z', ...one })), ...more });

const said = (r) => { if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
export function projectIn(parent, name) {
  const root = path.join(parent, name);
  fs.mkdirSync(root, { recursive: true });
  const git = (...args) => said(spawnSync('git', ['-c', 'user.name=Example', '-c', 'user.email=example@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8' }));
  const commit = (files) => {
    for (const [file, content] of Object.entries(files)) {
      const at = path.join(root, file);
      if (content === null) { fs.rmSync(at, { force: true }); continue; }
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, typeof content === 'string' ? content : JSON.stringify(content));
    }
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'A step');
    return git('rev-parse', 'HEAD');
  };
  /** The main branch of the platform, as this clone fetched it, with these rules. */
  const onMain = (files) => {
    git('checkout', '-q', '-B', 'main');
    git('update-ref', 'refs/remotes/origin/main', commit({ 'README.md': 'An example.\n', ...files }));
    git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    git('checkout', '-q', '-B', 'feature/PRE-70');
  };
  git('init', '-q');
  return { root, git, commit, onMain };
}
