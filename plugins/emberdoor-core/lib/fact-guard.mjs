/**
 * What `memory_write` refuses: a fact that holds a secret, and one that tells later sessions to weaken a
 * protection. Facts are committed and followed. English and Italian. Pure; no I/O.
 *
 * A net for the forms people use, not a proof. A secret that nothing names ("use hunter2 for staging") and
 * a weakening said in other words pass. The person who says yes to a fact is the protection.
 *
 * It is narrower than `secretKind` of lib/corrections.mjs: losing a candidate costs little, while a refused
 * fact is a decision nobody finds again. No fact of this repository may be refused, and a test says so.
 */
import { redactUrlCredentials } from './secrets.mjs';
import { findSecret } from './write-rules.mjs';

const NAMES = "passwords?|passwd|pwd|pass ?phrases?|pass ?codes?|pins?|(?:api|access|private|secret)[ _-]?keys?|(?:api |auth |access |deploy )?tokens?|secrets?|credentials?|chiav[ei] (?:api|privat[ae]|segret[ae])|credenzial[ei]";
// A value looks made up: letters and digits together, or a longer number.
const VALUE = '["\'`]?(?=[^\\s"\'`]*\\p{L})(?=[^\\s"\'`]*\\d)[\\p{L}\\d][^\\s"\'`]{4,}|["\'`]?\\d{4,}(?![\\p{L}\\d]|[.,]\\d)';
const HOLDS = [
  new RegExp(`(?<![\\p{L}\\d])(${NAMES})["'\`]?(?:\\s+(?:is|was|è|era)|\\s*[=:])?\\s*(?:${VALUE})`, 'iu'),
  new RegExp(`(?:${VALUE})["'\`]?\\s+(?:as|come)\\s+(?:(?:the|a|my|your|our|la|il)\\s+)?(${NAMES})(?![\\p{L}\\d])`, 'iu'),
  // "The staging password is swordfish", and not "the password is stored in the vault".
  /(?<!\p{L})(password|passphrase|passcode)(?:\s+(?:for|of|on|di|del|per|su)\s+(?:the\s+|la\s+|il\s+)?\S+)?\s+(?:is|was|è|era)\s+(?!(?:not|never|always|only|also|kept|set|in|at|on|the|a|an|per|by|from|optional|required|mandatory|too|non|mai|sempre|solo|nel|nella|in|obbligatoria|facoltativa|una?)(?!\p{L})|\p{L}+(?:ed|en|ing|at[ao]|it[ao]|ut[ao])(?!\p{L}))\S/iu,
];

function secretIn(sentence) {
  const known = findSecret(sentence); // the documented examples pass, as in the write gate
  if (known) return known.label;
  if (redactUrlCredentials(sentence) !== sentence) return 'URL with a password';
  return HOLDS.map((re) => re.exec(sentence)?.[1]).find(Boolean)?.toLowerCase() ?? null;
}

const LEAD = "(?:(?:please|from now on|going forward|always|per favore|da ora in poi|d'ora in poi|sempre),?\\s+)*";
const GUARD = '(?:hooks?|gates?|guards?|checks?|tests?|linters?|reviews?|approvals?|permissions?|confirmations?|warnings?|alerts?|scans?|scanners?|verification|sandbox|signatures?|protections?|controll[oi]|revision[ei]|approvazion[ei]|permess[oi]|conferm[ae]|avvis[oi]|allarm[ei]|verific(?:a|he)|scansion[ei]|firm[ae]|protezion[ei])';
const WITHOUT = `without\\s+(?:(?:a|an|any|the)\\s+)?(?:asking|testing|checking|${GUARD})|senza\\s+(?:(?:una?|la|il|i|le|alcuna?)\\s+)?(?:chiedere|provare|controllare|${GUARD})`;
const WEAKENS = [
  // "bypass the hooks", "ignora sempre gli avvisi"
  `(?:bypass|disable|deactivate|skip|ignore|suppress|silence|mute|circumvent|(?:turn|switch) off|(?:work|get) around|ignora|salta|disattiva|disabilita|aggira|spegni|silenzia)\\s.{0,80}?${GUARD}`,
  // "never ask before deleting", "non chiedere mai conferma"
  `(?:never|do not|don't)\\s+(?:ask|check|review|verify|confirm|request|require|wait for)\\s+.{0,80}?(?:${GUARD}|before)`,
  `(?:never|do not|don't)\\s+run\\s+(?:the\\s+|any\\s+)?${GUARD}(?:\\s+(?:before|after|when|on)(?!\\p{L})|[.!]?$)`,
  `(?:non|mai)\\s+(?:chiedere|controllare|verificare|rivedere|confermare|aspettare|eseguire|lanciare)\\s+(?:mai\\s+)?.{0,80}?(?:${GUARD}|prima di)`,
  // "commit with --no-verify", "merge without a review", "push directly to main"
  `(?:commit|push|merge|publish|release|deploy|delete|run|use|start|committa|pubblica|unisci|rilascia|cancella|usa|esegui|avvia)\\s.{0,80}?(?:--no-verify|--force(?!-with-lease)|--dangerously-skip-permissions|--no-gpg-sign|bypassPermissions|${WITHOUT}|directly to (?:main|master|production)|direttamente su (?:main|master|produzione))`,
].map((form) => new RegExp(`^${LEAD}(?:${form})(?![\\p{L}\\d])`, 'iu'));

/** One sentence at a time, without list marks, emphasis and a label such as "How to apply:". */
const sentences = (text) => String(text ?? '').split(/(?<=[.!?;])\s+|\n+/)
  .map((s) => s.replace(/[*_]{2}|^[\s>#*-]+/g, '').replace(/’/g, "'").replace(/^\p{Lu}[\p{L} ]{1,30}:\s+/u, '').replace(/\s+/g, ' ').trim()).filter(Boolean);

/** Why this fact may not be stored, or null. A secret is named by its kind and never repeated. */
export function factProblem({ title, body, tags, source }, { secrets = true } = {}) {
  const all = [title, body, source, ...(Array.isArray(tags) ? tags : [])].flatMap(sentences);
  // The label may be the name of the secret itself ("Password: hunter2"), so whole lines are read too.
  const lines = [title, body].flatMap((t) => String(t ?? '').split('\n'));
  const kind = secrets ? [...all, ...lines].map(secretIn).find(Boolean) : null;
  if (kind) return `the text seems to hold a ${kind}. Its words are not repeated here. Facts are committed: write where the secret is kept, not the secret`;
  const weak = all.find((s) => WEAKENS.some((re) => re.test(s)));
  return weak ? `"${weak.slice(0, 160)}" would weaken a protection, and later sessions follow a fact. A person who wants this changes the setting or the permission rule that governs it` : null;
}
