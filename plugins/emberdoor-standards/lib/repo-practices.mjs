/**
 * What a repository shows about ten practices of secure development. Each practice gets the list of files and a way to
 * read one, and returns { findings: [{ file, line?, message }], nothing? }. `nothing` says why there was nothing to
 * judge, which is a 2 and never a pass. A file that cannot be read is reported by `read` itself.
 * Texts are searched by line, not parsed as YAML: a build file can use every form of it. Node standard library only.
 */
import { lockfileFindings } from './lockfiles.mjs';
import { apiTimes } from './openapi-times.mjs';

const at = (files, re) => files.filter((f) => re.test(f));
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/* ------------------------------------------------------------- workflows */

const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const NO_WORKFLOW = 'there is no file in .github/workflows, and no other build system is read';
/** Without the comment of a line: a tool named in a comment does not run. */
const code = (text) => text.split('\n').map((l) => l.replace(/(^|\s)#.*$/, '$1')).join('\n');
/** The block under a key at the start of a line. */
const block = (text, key) => new RegExp(`^["']?${key}["']?:(.*(?:\\n(?:[ \\t].*|\\s*))*)`, 'm').exec(text)?.[1] ?? '';

function workflows(c) {
  return at(c.files, WORKFLOW).flatMap((file) => {
    const text = c.read(file);
    return text === null ? [] : [{ file, text: code(text), raw: text }];
  });
}

/** The scripts of every package.json, by name, so that `npm run x` in a workflow can be followed. */
function npmScripts(c) {
  const all = {};
  for (const file of at(c.files, /(^|\/)package\.json$/)) {
    const value = c.json(file);
    for (const [name, text] of Object.entries(value?.scripts ?? {})) all[name] = `${all[name] ?? ''}\n${text}`;
  }
  return all;
}

/** A workflow with the scripts it runs written under it, two steps deep. */
function followed(text, scripts) {
  let whole = text;
  for (let i = 0; i < 2; i += 1) {
    const called = [...whole.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:(?:run|run-script)\s+)?([\w:.-]+)/g)].map((m) => m[1]);
    whole = [text, ...new Set(called)].map((n, j) => (j ? scripts[n] ?? '' : n)).join('\n');
  }
  return whole;
}

/* ------------------------------------------------------------- practices */

function disclosure(c) {
  const [file] = at(c.files, /^(?:\.github\/|docs\/)?SECURITY\.(?:md|rst|txt)$/i);
  if (!file) return { findings: [{ file: 'SECURITY.md', message: 'there is no SECURITY.md in the root, in .github or in docs' }] };
  const text = c.read(file);
  if (text === null) return { findings: [] };
  const contact = /[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/\S+|security advisor|report a vulnerability/i.test(text);
  const process = /coordinated|responsible disclosure|disclosure (?:policy|process|timeline)|report(?:ed)?\b[^.\n]{0,60}\bprivate|private(?:ly)?\b[^.\n]{0,60}\breport|do not (?:open|file|create) (?:a )?public|embargo/i.test(text);
  return { findings: [
    ...(contact ? [] : [{ file, message: 'it names no contact: an address, a page or a private form' }]),
    ...(process ? [] : [{ file, message: 'it does not say what the process of disclosure is: how to report in private and what happens then' }]),
  ] };
}

const RELEASES = /gh release (?:create|upload)|softprops\/action-gh-release|actions\/create-release|goreleaser|semantic-release|npm publish|docker push|twine upload|cargo publish/;
const SBOM = /cyclonedx|spdx|\bsbom\b|\bsyft\b/i;
function releaseSbom(c) {
  const flows = workflows(c);
  if (!flows.length) return { findings: [], nothing: NO_WORKFLOW };
  const scripts = npmScripts(c);
  const making = flows.map((f) => ({ ...f, whole: followed(f.text, scripts) })).filter((f) => RELEASES.test(f.whole));
  if (!making.length) return { findings: [], nothing: 'no workflow makes a release in a way this knows' };
  return { findings: making.filter((f) => !SBOM.test(f.whole)).map((f) => ({ file: f.file, message: 'it makes a release and no software bill of materials (CycloneDX or SPDX) with it' })) };
}

function pinnedActions(c) {
  const flows = [...workflows(c), ...at(c.files, /(^|\/)action\.ya?ml$/).flatMap((file) => { const t = c.read(file); return t === null ? [] : [{ file, text: code(t) }]; })];
  if (!flows.length) return { findings: [], nothing: NO_WORKFLOW };
  let seen = 0;
  const findings = flows.flatMap(({ file, text }) => [...text.matchAll(/^[ \t]*(?:-[ \t]+)?["']?uses["']?:[ \t]*["']?([^\s"'#]+)/gm)].flatMap((m) => {
    seen += 1;
    const ok = m[1].startsWith('./') || /@[0-9a-f]{40}$/.test(m[1]) || /@sha256:[0-9a-f]{64}$/.test(m[1]);
    return ok ? [] : [{ file, line: lineOf(text, m.index), message: `${m[1]} is not pinned to a full commit SHA, so its code can change` }];
  }));
  return seen ? { findings } : { findings, nothing: 'no workflow uses an action' };
}

const UPDATES = /^(?:\.github\/dependabot\.ya?ml|(?:\.github\/|\.gitlab\/)?renovate\.json5?|\.renovaterc(?:\.json5?)?)$/;
function dependencyUpdates(c) {
  const found = at(c.files, UPDATES);
  if (found.some((f) => (c.read(f) ?? '').trim())) return { findings: [] };
  if (found.length) return { findings: [], ...(c.unread() ? {} : { nothing: `${found[0]} is empty` }) };
  if (at(c.files, /(^|\/)package\.json$/).some((f) => c.json(f)?.renovate)) return { findings: [] };
  return { findings: [{ file: '.github/dependabot.yml', message: 'nothing proposes new versions of the dependencies: no Dependabot and no Renovate configuration' }] };
}

const TESTS = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test\b|\bnode\s+(?:--[\w=-]+\s+)*--test\b|\b(?:vitest|jest|mocha|pytest|tox|nox|rspec|phpunit|playwright test|go test|cargo test|dotnet test|ctest|mvnw?\s[^\n]*(?:test|verify)|gradlew?\s[^\n]*(?:test|check))\b/;
const THRESHOLD = /--test-coverage-(?:lines|branches|functions)[= ]\d|--cov-fail-under|fail_under|coverage[_-]?threshold|check-coverage|--coverage-threshold|thresholds?["']?\s*[:=]\s*[{\d]|<minimum>|minimum\s*=\s*["']?0?\.\d|--fail-under|fail-under-lines/i;
const CONFIG = /(^|\/)(?:(?:vitest|vite|jest|karma)\.config\.[cm]?[jt]s|package\.json|\.nycrc(?:\.json)?|\.c8rc(?:\.json)?|pyproject\.toml|setup\.cfg|\.coveragerc|tox\.ini|pom\.xml|build\.gradle(?:\.kts)?)$/;
function testsOnPr(c) {
  const flows = workflows(c);
  if (!flows.length) return { findings: [], nothing: NO_WORKFLOW };
  const scripts = npmScripts(c);
  const onPr = flows.filter((f) => /\bpull_request(?:_target)?\b/.test(block(f.text, 'on'))).map((f) => ({ ...f, whole: followed(f.text, scripts) }));
  const testing = onPr.filter((f) => TESTS.test(f.whole));
  if (!testing.length) return { findings: [{ file: '.github/workflows', message: 'no workflow runs tests on a pull request' }] };
  if (testing.some((f) => THRESHOLD.test(f.whole))) return { findings: [] };
  if (at(c.files, CONFIG).some((f) => THRESHOLD.test(c.read(f) ?? ''))) return { findings: [] };
  return { findings: [{ file: testing[0].file, message: 'the tests run on a pull request, and no threshold makes them fail when they cover less' }] };
}

/** A ruleset for branches as GitHub exports it. One for tags or pushes does not protect the main branch. */
const isRuleset = (v) => v !== null && typeof v === 'object' && Array.isArray(v.rules) && typeof v.enforcement === 'string' && (v.target ?? 'branch') === 'branch';
function ownersAndRules(c) {
  const findings = [];
  const [owners] = at(c.files, /^(?:\.github\/|docs\/|\.gitlab\/)?CODEOWNERS$/);
  const text = owners ? c.read(owners) : '';
  if (!owners) findings.push({ file: '.github/CODEOWNERS', message: 'nobody is named as the owner of the code' });
  else if (text !== null && !/^\s*[^#\s]\S*\s+\S*@\S+/m.test(text)) findings.push({ file: owners, message: 'no line gives a path to an owner' });
  const exported = at(c.files, /(?:ruleset|branch-protection)[^/]*\.json$|(?:^|\/)rulesets\/[^/]+\.json$/i).filter((f) => [c.json(f)].flat().some(isRuleset));
  if (!exported.length) findings.push({ file: '.github/rulesets', message: 'there is no exported ruleset, so the files do not show what protects the main branch: gh api repos/<owner>/<repo>/rulesets/<id>' });
  return { findings };
}

const SCANNER = /gitleaks|trufflehog|detect-secrets|ggshield|git-secrets|secretlint/i;
const SCANNER_FILE = /(^|\/)(?:\.gitleaks\.toml|gitleaks\.toml|\.secrets\.baseline|\.trufflehog\.ya?ml|\.gitguardian\.ya?ml|\.secretlintrc(?:\.\w+)?)$|^\.github\/secret_scanning\.ya?ml$/;
function secretScanning(c) {
  const own = at(c.files, SCANNER_FILE);
  if (own.some((f) => (c.read(f) ?? '').trim())) return { findings: [] };
  const callers = [...workflows(c).map((f) => f.text), ...at(c.files, /^\.pre-commit-config\.ya?ml$/).map((f) => code(c.read(f) ?? ''))];
  if (callers.some((t) => SCANNER.test(t)) || (own.length && c.unread())) return { findings: [] };
  return { findings: [{ file: '.gitleaks.toml', message: 'no file configures a search for secrets, and no workflow runs one' }] };
}

const ACCESSIBILITY = /\baxe\b|axe-core|@axe-core|pa11y|\ba11y\b|accessib|lighthouse|\blhci\b/i;
function accessibilityInCi(c) {
  const flows = workflows(c);
  if (!flows.length) return { findings: [], nothing: NO_WORKFLOW };
  const scripts = npmScripts(c);
  if (flows.some((f) => ACCESSIBILITY.test(followed(f.text, scripts)))) return { findings: [] };
  return { findings: [{ file: '.github/workflows', message: 'no workflow runs an accessibility test, by itself or through a script of package.json' }] };
}

/** practice id -> what it looks at. The ids are arguments of the script and stand in the pack. */
export const PRACTICES = Object.freeze({
  disclosure, 'release-sbom': releaseSbom, 'pinned-actions': pinnedActions, lockfiles: (c) => lockfileFindings(c),
  'dependency-updates': dependencyUpdates, 'tests-on-pr': testsOnPr, 'owners-and-rules': ownersAndRules,
  'secret-scanning': secretScanning, 'accessibility-in-ci': accessibilityInCi, 'api-times': (c) => apiTimes(c),
});
