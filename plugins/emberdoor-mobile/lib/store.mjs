// K-X1: the length of each listing field in the store's own unit. K-X2: is there a way to delete an
// account? K-X2 matches names in text, so it flags for review and never passes.
import { defect, note, review, unmeasured } from './report.mjs';
import { RULES } from './cli.mjs';
import { readBytes, readText, stripComments } from './files.mjs';

const PLAY_PATH = /(^|\/)fastlane\/metadata\/android\/[^/]+\/([^/]+)$/;
const APPLE_PATH = /(^|\/)fastlane\/metadata\/(?!android\/|review_information\/)[^/]+\/([^/]+)$/;
const SOURCE = /\.(swift|kt|java|dart|js|jsx|ts|tsx|m|mm)$/;
const TEST_FILE = /(^|\/)(__tests__|tests?|androidTest)\/|\.(test|spec)\./;
const CREATES = /sign_?up|createUserWithEmail|create_?account|register_?(user|account)/i;
const DELETES = /delete_?account|account_?delet|delete-account|delete_?user|remove_?account/i;
const WEB_LINK = /https?:\/\/\S*delet/i;

/** The text of a metadata file, without its final line ends; null when it is not UTF-8. */
function listingText(report, root, file) {
  const bytes = readBytes(report, 'K-X1', root, file);
  if (bytes === null) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n/g, '\n').replace(/\n+$/, '');
  } catch {
    return void unmeasured(report, 'K-X1', file, 'is not UTF-8 text') ?? null;
  }
}

export function checkListing(report, root, files) {
  const { play, apple, checkedOn } = RULES.storeListing;
  let seen = 0;
  for (const file of files) {
    const [pattern, limits] = PLAY_PATH.test(file) ? [PLAY_PATH, play] : [APPLE_PATH, apple];
    const name = pattern.exec(file)?.[2];
    const limit = limits.find((l) => l.file === name);
    if (!limit) continue;
    seen += 1;
    const text = listingText(report, root, file);
    if (text === null) continue;
    const length = limit.unit === 'bytes' ? Buffer.byteLength(text, 'utf8') : [...text].length;
    if (length > limit.max) defect(report, 'K-X1', file, `${limit.field} is ${length} ${limit.unit}, the limit is ${limit.max} (read ${checkedOn})`);
  }
  if (!seen) unmeasured(report, 'K-X1', 'fastlane/metadata', 'no store metadata is in the repository: the listing lives in the store consoles');
  else note(report, 'K-X1 read repository files only: the live listing was not compared. A character is counted as one code point');
}

export function checkAccountDeletion(report, root, files) {
  const sources = files.filter((f) => SOURCE.test(f) && !TEST_FILE.test(f));
  if (!sources.length) return void unmeasured(report, 'K-X2', root, 'no application source was found');
  const code = sources.map((f) => stripComments(readText(report, 'K-X2', root, f) ?? ''));
  if (!code.some((t) => CREATES.test(t))) return void review(report, 'K-X2', 'source', 'no account creation was recognised by name: this does not show that there is none');
  const inApp = code.some((t) => DELETES.test(t));
  const web = files.filter((f) => /(^|\/)fastlane\/metadata\/.+\.txt$/.test(f)).some((f) => WEB_LINK.test(readText(report, 'K-X2', root, f) ?? ''));
  if (!inApp) review(report, 'K-X2', 'source', 'accounts are created and no in-app deletion path was recognised');
  if (!web) review(report, 'K-X2', 'fastlane/metadata', 'accounts are created and no web address for deletion is in the listing metadata (Google Play asks for one)');
  if (inApp && web) review(report, 'K-X2', 'source', 'a deletion name and a web address were found: try both, the names do not show that they work');
}
