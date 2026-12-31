/**
 * A release is asked while a decision that holds releases is open (ROADMAP M133, REQ-CONS-IND-034). Node standard library only.
 *
 *   isRelease(text)                      does the line create a version, a release or a published package?
 *   releaseQuestion({ policy, texts })   the text of the question, or null
 *
 * It fires only where a person chose an industry pack in `industry.packs`. A command it does not know, or a release
 * made on a web page, is not seen.
 */
import { baseName, commandsOf, programAt } from './command-words.mjs';
import { config } from './emberdoor.mjs';
import { chosenPacks, the } from './industry.mjs';
import { openDecisions } from './industry-packs.mjs';
import { step } from './judge-budget.mjs';
import { stateName } from './state-folders.mjs';

const PUBLISH = { npm: ['publish', 'version'], pnpm: ['publish', 'version'], yarn: ['publish', 'version'], bun: ['publish'], cargo: ['publish', 'release'], twine: ['upload'], poetry: ['publish'], uv: ['publish'], flit: ['publish'], hatch: ['publish'], gem: ['push'], docker: ['push'], podman: ['push'], helm: ['push'], mvn: ['deploy', 'release:perform', 'release:prepare'], mvnw: ['deploy', 'release:perform', 'release:prepare'], gradle: ['publish', 'publishToMavenCentral', 'publishAllPublicationsToMavenCentralRepository'], gradlew: ['publish', 'publishToMavenCentral'], goreleaser: ['release'], vsce: ['publish'], eas: ['submit', 'update'], fastlane: ['release', 'deliver', 'supply', 'pilot', 'upload_to_app_store', 'upload_to_play_store'], dotnet: ['push'], nuget: ['push'], gh: ['release'], glab: ['release'] };
const ALWAYS = new Set(['semantic-release', 'release-it', 'standard-version', 'np', 'lerna-publish']);
const READS_TAG = new Set(['-l', '--list', '-v', '--verify', '-d', '--delete', '--contains', '--no-contains', '--points-at', '--merged', '--no-merged', '--sort']);
const DRY = new Set(['--dry-run', '--help', '-h', '--draft-only']);

/** Programs that start another: the word after which it stands, or null when it stands at once. */
const RUNNERS = new Map([['npx', null], ['bunx', null], ['uvx', null], ['uv', ['run', 'x']], ['pipx', ['run']], ['poetry', ['run']], ['pdm', ['run']], ['hatch', ['run']], ['pnpm', ['run', 'exec', 'dlx']], ['yarn', ['run', 'exec', 'dlx']], ['npm', ['run', 'run-script', 'exec']], ['bun', ['run', 'x']]]);
/** Programs whose first word can be a target of the project; one called "release" or "publish" is taken at its word. */
const SCRIPTS = new Set(['make', 'gmake', 'just', 'task', 'pnpm', 'yarn', 'invoke', 'poe', 'rake']);
const OWN_SCRIPT = /^(?:release|publish)(?::[\w-]+)?$/;

function publishes(words) {
  step(words.length);
  const name = baseName(words[0] ?? '');
  const args = words.slice(1);
  if (args.some((a) => DRY.has(a))) return false;
  if (RUNNERS.has(name)) {
    const at = RUNNERS.get(name) ? args.findIndex((a) => RUNNERS.get(name).includes(a)) + 1 : args.findIndex((a) => !a.startsWith('-'));
    const rest = at === 0 && RUNNERS.get(name) ? [] : args.slice(Math.max(at, 0));
    if (rest.length && (OWN_SCRIPT.test(rest[0]) || publishes(rest))) return true;
  }
  if (SCRIPTS.has(name) && OWN_SCRIPT.test(args.find((a) => !a.startsWith('-')) ?? '')) return true;
  if (['docker', 'podman', 'buildah', 'nerdctl'].includes(name) && args.includes('--push')) return true;
  if (name === 'git') {
    const sub = args.filter((a, i) => !(a.startsWith('-') || ['-C', '-c'].includes(args[i - 1])));
    const flags = args.filter((a) => a.startsWith('-')).map((a) => a.split('=')[0]);
    if (sub[0] === 'tag') return sub.length > 1 && !flags.some((f) => READS_TAG.has(f));
    return sub[0] === 'push' && (flags.some((f) => ['--tags', '--follow-tags'].includes(f)) || sub.slice(1).some((a) => /^(?:refs\/tags\/|v?\d+\.\d+)|:refs\/tags\//.test(a)));
  }
  if (name === 'gh' || name === 'glab') {
    if (args[0] === 'api') return args.some((a) => /(?:^|\/)releases\/?$/.test(a)) && args.some((a, i) => /^(?:-f|-F|--field|--raw-field|--input)/.test(a) || (/^(?:-X|--method)$/.test(args[i - 1] ?? '') && /^post$/i.test(a)) || /^(?:-X|--method=)post$/i.test(a));
    if (args[0] === 'workflow') return args[1] === 'run' && args.slice(2).some((a) => /(?:^|[^a-z])(?:release|publish)/i.test(a));
    return args[0] === 'release' && args[1] === 'create';
  }
  return ALWAYS.has(name) || Boolean(Object.hasOwn(PUBLISH, name) && args.some((a) => PUBLISH[name].includes(a)));
}

export const isRelease = (text) => commandsOf(text).some((c) => publishes(c.words.slice(programAt(c.words)).map((w) => w.text)));

export function releaseQuestion({ policy, texts }) {
  const levels = policy.chain.map((root) => ({ root, cfg: config(root) })).filter((l) => chosenPacks(l.cfg).length);
  if (!levels.length || !texts.some(isRelease)) return null;
  const found = levels.map((l) => ({ ...openDecisions({ ...l, blocks: 'release' }), root: l.root }));
  const lines = found.flatMap((f) => [
    ...f.missing.map((id) => `- The pack "${id}" is chosen and not installed, so its questions cannot be read.`),
    ...f.disagree.map((d) => `- The profile says "${d.fact}": ${d.profile} and the decision ${d.decision} says the opposite. A person settles which is right.`),
    ...f.open.map((d) => `- ${d.pack} ${d.id}: ${d.question} For ${the(d.ownerRole)}. ${d.refused ? `The recorded answer is "${d.record.answer}".` : d.state === 'unreadable' ? 'The record cannot be read.' : d.problem === 'no record' ? 'Nobody has recorded an answer.' : `The record ${d.problem}.`}`),
  ]);
  if (!lines.length) return null;
  return `This command prepares a release, and a question that holds releases is open:\n${lines.join('\n')}\n` +
    `The person named there writes the answer in ${stateName(found[0].root)}/industry/decisions/ (\`emberdoor industry decisions new <pack> <decision>\` makes the empty form). Emberdoor never answers it.`;
}
