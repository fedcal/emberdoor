/**
 * A release is asked while a decision that holds releases is open (ROADMAP M133, REQ-CONS-IND-034). Node standard library only.
 *
 *   isRelease(text)                      does the line create a version, a release or a published package?
 *   releaseQuestion({ policy, texts })   the text of the question, or null
 *
 * It fires only where a person chose an industry pack in `industry.packs`. A command it does not know, or a release
 * made on a web page, is not seen.
 */
import { baseName, commandsOf } from './command-words.mjs';
import { config } from './emberdoor.mjs';
import { chosenPacks, the } from './industry.mjs';
import { openDecisions } from './industry-packs.mjs';
import { stateName } from './state-folders.mjs';

const PUBLISH = { npm: ['publish', 'version'], pnpm: ['publish', 'version'], yarn: ['publish', 'version'], bun: ['publish'], cargo: ['publish', 'release'], twine: ['upload'], poetry: ['publish'], uv: ['publish'], flit: ['publish'], hatch: ['publish'], gem: ['push'], docker: ['push'], podman: ['push'], helm: ['push'], mvn: ['deploy', 'release:perform', 'release:prepare'], mvnw: ['deploy', 'release:perform', 'release:prepare'], gradle: ['publish', 'publishToMavenCentral', 'publishAllPublicationsToMavenCentralRepository'], gradlew: ['publish', 'publishToMavenCentral'], goreleaser: ['release'], vsce: ['publish'], eas: ['submit', 'update'], fastlane: ['release', 'deliver', 'supply', 'pilot', 'upload_to_app_store', 'upload_to_play_store'], dotnet: ['push'], nuget: ['push'], gh: ['release'], glab: ['release'] };
const ALWAYS = new Set(['semantic-release', 'release-it', 'standard-version', 'np', 'lerna-publish']);
const READS_TAG = new Set(['-l', '--list', '-v', '--verify', '-d', '--delete', '--contains', '--no-contains', '--points-at', '--merged', '--no-merged', '--sort']);
const DRY = new Set(['--dry-run', '--help', '-h', '--draft-only']);

function publishes(words) {
  const at = words.findIndex((w) => !/^(?:sudo|env|npx|bunx|command|time|\w+=.*|exec)$/.test(w));
  const name = baseName(words[at] ?? '');
  const args = words.slice(at + 1);
  if (args.some((a) => DRY.has(a))) return false;
  if (name === 'git') {
    const sub = args.filter((a, i) => !(a.startsWith('-') || ['-C', '-c'].includes(args[i - 1])));
    const flags = args.filter((a) => a.startsWith('-')).map((a) => a.split('=')[0]);
    if (sub[0] === 'tag') return sub.length > 1 && !flags.some((f) => READS_TAG.has(f));
    return sub[0] === 'push' && (flags.some((f) => ['--tags', '--follow-tags'].includes(f)) || sub.slice(1).some((a) => /^(?:refs\/tags\/|v?\d+\.\d+)/.test(a)));
  }
  if (name === 'gh' || name === 'glab') return args[0] === 'release' && args[1] === 'create';
  return ALWAYS.has(name) || Boolean(Object.hasOwn(PUBLISH, name) && args.some((a) => PUBLISH[name].includes(a)));
}

export const isRelease = (text) => commandsOf(text).some((c) => publishes(c.words.map((w) => w.text)));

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
