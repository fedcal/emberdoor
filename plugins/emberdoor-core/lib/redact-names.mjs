/**
 * Which names say "credential" (REQ-SP-026; M100 re-review N1). Shared by the text finders and the
 * tree walk of lib/diagnose-redact.mjs. The output audit (lib/diagnose-audit.mjs) keeps a list of
 * its own on purpose. Node standard library only; pure.
 */

// Anywhere in the name, in any case.
const ANYWHERE = /pass(?:word|wd|phrase|code)|pwd|pswd|secret|token|api[_-]?key|private[_-]?key|auth|credential|cookie|(?:access|account|encrypt(?:ion)?|signing|master|shared|storage|deploy|license|hmac|ssh|webhook|admin|root)[_-]?key/i;
// Only as the last word of the name: `DB_PASS`, `dbPass`, `sig`, `X-Amz-Signature`. Never as a
// substring, so `compass`, `bypass_cache` and `passed` stay ordinary words.
const LAST_WORD = /(?:^|[_.-])(?:pass|requirepass|pw|sig)[0-9]*$|-signature$/i;
// A command flag that ends in `pass`: `-storepass`, `--keypass`.
const FLAG_PASS = /^-.*(?<!by)pass$/i;
const LAST_CAMEL = /[a-z](?:Pass|Pw)$/;
// An environment variable that ends in _KEY, unless the word before it says it is another kind of key.
const ENV_KEY = /(?:^|[.-])(?:[A-Z0-9]+_)+KEY$/;
const ENV_KEY_OTHER = /(?:^|_)(?:PRIMARY|FOREIGN|PUBLIC|CACHE|SORT|PARTITION|UNIQUE|ROW|IDEMPOTENCY|REGISTRY|INDEX|MAP|HOT)_KEY$/;
// Words that hold a keyword and name no credential: a token COUNT, an author, a tokenizer. Only the
// word itself is taken out: `TOKENIZER_API_KEY` is still an API key.
const BENIGN = /author(?:s|ed|ship|ity|ities)?(?![a-z])|(?:max|input|output|total|prompt|completion|cache|cached|read|creation|reasoning|thinking|num)[_-]?tokens(?![a-z])|tokeni[sz](?:e|ed|er|ers|es|ing|ation)(?![a-z])/gi;

/** True when `name` says credential (after the benign words are taken out). */
export function isCredentialName(name) {
  const s = String(name).replace(BENIGN, '|');
  return ANYWHERE.test(s) || LAST_WORD.test(s) || LAST_CAMEL.test(s) || FLAG_PASS.test(s) || (ENV_KEY.test(s) && !ENV_KEY_OTHER.test(s));
}

/** `PWD`, `OLDPWD`: the working directory, unless the value beside it is not a path. */
export const isDirectoryName = (name) => /^(?:OLD)?PWD$/i.test(name);

/** Every place a credential name may start: the seeds the finder looks at. */
export const NAME_SEED = /pass|pwd|pswd|secret|token|key|auth|credential|cookie|sig|pw/gi;
