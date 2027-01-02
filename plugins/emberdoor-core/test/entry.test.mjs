/**
 * A script that asks "was I started as a program?" must get the same answer through a link, a linked
 * folder or other capital letters. A wrong "no" is exit 0 with nothing checked.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

/** Script -> arguments that end at once, write nothing and say something. */
const STARTED = {
  'plugins/emberdoor-business/scripts/fleet-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/metric-compute.mjs': [],
  'plugins/emberdoor-pmo/scripts/jira-read.mjs': ['--no-such-option'],
  'plugins/emberdoor-pmo/scripts/jira-task.mjs': ['--help'],
  'scripts/check-mark-contrast.mjs': ['--no-such-option'],
  'scripts/check-sarif-schema.mjs': ['--no-such-option'],
  'scripts/market-watch.mjs': ['--no-such-option'],
  'scripts/demo/replay.mjs': ['--no-such-option'],
  'scripts/contributors.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/review-due.mjs': ['--no-such-option'],
  'plugins/emberdoor-games/scripts/check-assets.mjs': [],
  'plugins/emberdoor-games/scripts/run-game.mjs': [],
  'plugins/emberdoor-infra/scripts/check-host.mjs': [],
  'plugins/emberdoor-marketing/scripts/check-image-set.mjs': [],
  'plugins/emberdoor-marketing/scripts/check-post.mjs': [],
  'plugins/emberdoor-marketing/scripts/check-subtitles.mjs': [],
  'plugins/emberdoor-marketing/scripts/check-video.mjs': [],
  'plugins/emberdoor-mobile/scripts/check-account-deletion.mjs': ['--no-such-option'],
  'plugins/emberdoor-mobile/scripts/check-android.mjs': ['--no-such-option'],
  'plugins/emberdoor-mobile/scripts/check-release-plan.mjs': ['--no-such-option'],
  'plugins/emberdoor-mobile/scripts/check-store-listing.mjs': ['--no-such-option'],
  'plugins/emberdoor-mobile/scripts/check-cross-platform.mjs': ['--no-such-option'],
  'plugins/emberdoor-mobile/scripts/check-ios.mjs': ['--no-such-option'],
  'plugins/emberdoor-office/scripts/companion.mjs': ['--no-such-option'],
  'plugins/emberdoor-office/scripts/office-record.mjs': ['--no-such-option'],
  'plugins/emberdoor-office/scripts/office.mjs': ['--no-such-option'],
  'plugins/emberdoor-people/scripts/check-names.mjs': [],
  'plugins/emberdoor-research/scripts/report-survey.mjs': [],
  'plugins/emberdoor-sales/scripts/check-catalogue.mjs': [],
  'plugins/emberdoor-sales/scripts/check-price-floor.mjs': [],
  'plugins/emberdoor-security/scripts/check-incident.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/check-ir-runbook.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/check-test-authorisation.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/triage-vulnerabilities.mjs': ['--no-such-option'],
  'plugins/emberdoor-infra/scripts/check-first-boot.mjs': ['--no-such-option'],
  'plugins/emberdoor-infra/scripts/check-windows.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/check-detection-rules.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/check-exercises.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/cloud-posture.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/crypto-inventory.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/security-programme.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/test-authorization-status.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/test-phase.mjs': ['--no-such-option'],
  'plugins/emberdoor-security/scripts/test-rules.mjs': ['--no-such-option'],
  'plugins/emberdoor-service/scripts/live-verify.mjs': ['--no-such-option'],
  'plugins/emberdoor-service/scripts/problem-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-service/scripts/service-level-report.mjs': ['--no-such-option'],
  'plugins/emberdoor-standards/scripts/find-old-editions.mjs': ['--no-such-option'],
  'plugins/emberdoor-support/scripts/experience-metrics.mjs': [],
  'scripts/quickstart-timing.mjs': ['--runs', '0'],
  'scripts/refresh-react-advisories.mjs': ['--no-such-option'],
  'site/scripts/check-footer.mjs': ['no-such-folder'],
  'scripts/release-tags.mjs': ['--no-such-option'],
  'scripts/stuck-commands.mjs': ['--no-such-option'],
  'scripts/warm-browser.mjs': [],
  'plugins/emberdoor-graph/scripts/claims.mjs': ['--root', 'no-such-folder'],
  'plugins/emberdoor-graph/scripts/graph.mjs': ['--no-such-option'],
  'scripts/home-mission-check.mjs': [],
  'plugins/emberdoor-dev/lib/frontend-stack.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/choose-pattern/scripts/propose.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/choose-pattern/scripts/prove-rule.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/choose-pattern/scripts/recognise.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/find-existing-code/scripts/check-interface.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/find-existing-code/scripts/check-reuse-note.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/find-existing-code/scripts/judge-sharing.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/ux-review/scripts/check-review.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/ux-review/scripts/map-flow.mjs': ['--no-such-option'],
  'plugins/emberdoor-research/skills/docs-site/scripts/doc-normalise.mjs': ['--no-such-option'],
  'scripts/rename/rename.mjs': ['--no-such-option'],
  'scripts/rename/stubs.mjs': [],
  'plugins/emberdoor-dev/skills/check-rendered-page/scripts/check-page.mjs': [],
  'plugins/emberdoor-growth/skills/check-claim-sources/scripts/check-claims.mjs': [],
  'site/scripts/refresh-test-count.mjs': ['--no-such-option'],
  'site/scripts/fetch-pagefind-notices.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/choose-pattern/scripts/patterns.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/find-existing-code/scripts/find-duplicates.mjs': ['--no-such-option'],
  'plugins/emberdoor-dev/skills/find-existing-code/scripts/find-existing.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/assumption-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/benefits-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/board-pack-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/combination-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/comms-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/decision-rights-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/deliberation-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/okr-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/process-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/programme-health.mjs': ['--no-such-option'],
  'plugins/emberdoor-business/scripts/programme-record.mjs': ['--no-such-option'],
  'plugins/emberdoor-data/scripts/readout.mjs': ['--no-such-option'],
  'plugins/emberdoor-economics/scripts/cost-base-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-legal/scripts/contract-review-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-people/scripts/access-review.mjs': ['--no-such-option'],
  'plugins/emberdoor-people/scripts/job-ad-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-people/scripts/learning-plan-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-people/scripts/screening-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-pmo/scripts/impact-gate.mjs': ['--no-such-option'],
  'plugins/emberdoor-procurement/scripts/dpa-check.mjs': ['--no-such-option'],
  'plugins/emberdoor-procurement/scripts/sourcing-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-procurement/scripts/vendor-score.mjs': ['--no-such-option'],
  'plugins/emberdoor-research/scripts/brief-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-research/scripts/insight-lint.mjs': ['--no-such-option'],
  'plugins/emberdoor-sustainability/scripts/emissions-inventory.mjs': ['--no-such-option'],
};

/** These compare paths their own way and are filed apart. The picture kit records a hash of make-brand: change it with the kit. */
const FILED = ['site/scripts/make-brand.mjs', 'scripts/project-fill.mjs', 'scripts/github-roadmap-sync.mjs'];

/** Released dev skills share their own isMain, which already compares real paths. */
const RESOLVES_ITSELF = ['plugins/emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs'];

const sources = () => ['plugins', 'scripts', 'site/scripts'].flatMap((top) => fs.readdirSync(path.join(REPO, top), { recursive: true })
  .map((f) => `${top}/${f.split(path.sep).join('/')}`)
  .filter((f) => f.endsWith('.mjs') && !f.includes('node_modules') && !f.includes('/test/')));

const run = (script, args, env = process.env) => {
  const r = spawnSync(process.execPath, [script, ...args], { cwd: root, env, encoding: 'utf8', timeout: 60000 });
  return { status: r.status, said: `${r.stdout}${r.stderr}`.trim() };
};

let linked = 0;
/** A link to `target`, or null where the system refuses links. */
const link = (target, type) => {
  const at = path.join(root, `l${(linked += 1)}${type === 'dir' ? '' : '.mjs'}`);
  try { fs.symlinkSync(target, at, type === 'dir' ? 'junction' : 'file'); return at; } catch { return null; }
};

describe('a script started through another path answers as it does directly', () => {
  for (const [name, args] of Object.entries(STARTED)) {
    test(name, (t) => {
      const script = path.join(REPO, name);
      const direct = run(script, args);
      assert.notEqual(direct.said, '', 'started directly it says something');
      const file = link(script, 'file');
      const dir = link(path.dirname(script), 'dir');
      if (!file && !dir) return t.skip('this system refuses links');
      for (const [how, at] of [['a linked file', file], ['a linked folder', dir && path.join(dir, path.basename(script))]]) {
        if (!at) continue;
        const through = run(at, args);
        assert.equal(through.status, direct.status, `${how}: exit`);
        assert.notEqual(through.said, '', `${how}: silence`);
      }
      const shouted = path.join(path.dirname(script), `${path.basename(script, '.mjs').toUpperCase()}.mjs`);
      // Coverage off: where letter case does not count, V8 would report the same file a second time,
      // barely run, and pull the totals under the floor. Empty, not removed: Node passes a missing one on.
      if (fs.existsSync(shouted)) assert.equal(run(shouted, args, { ...process.env, NODE_V8_COVERAGE: '' }).status, direct.status, 'other capital letters: exit');
      return undefined;
    });
  }
});

test('no script decides this its own way, and every copy of the shared way is the same', () => {
  const own = /import\.meta\.url\s*(===|\.endsWith)|process\.argv\[1\]\)?\)?\s*===/;
  const offenders = sources().filter((f) => ![...FILED, ...RESOLVES_ITSELF].includes(f) && !f.endsWith('/entry.mjs')).filter((f) => own.test(fs.readFileSync(path.join(REPO, f), 'utf8')));
  assert.deepEqual(offenders, []);
  const users = sources().filter((f) => fs.readFileSync(path.join(REPO, f), 'utf8').includes('startedDirectly(import.meta.url)'));
  assert.deepEqual(users.sort(), Object.keys(STARTED).sort(), 'a script with a guard is started above');
  const copies = sources().filter((f) => f.endsWith('/entry.mjs'));
  assert.equal(new Set(copies.map((f) => fs.readFileSync(path.join(REPO, f), 'utf8'))).size, 1, `copies differ: ${copies.join(', ')}`);
});
