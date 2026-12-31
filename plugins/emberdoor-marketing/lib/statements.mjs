// What a text states that must rest on a source: a price, a refund or return term, a period, a date.
// The same file in emberdoor-marketing and emberdoor-support, which are installed apart.
const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre';
const NUMBERS = 'one|two|three|five|seven|ten|fourteen|fifteen|thirty|sixty|ninety|un[oa]?|due|tre|cinque|sette|dieci|quattordici|quindici|trenta|sessanta|novanta';

export const PRICE = /(?:[€$£]\s?\d|\b(?:EUR|USD|GBP|CHF)\s?\d|\d\s?(?:€|EUR\b|USD\b|GBP\b|CHF\b|euros?\b|dollars?\b))/iu;
export const PERIOD = new RegExp(`\\b(?:(?:\\d+|${NUMBERS}|a|an)[\\s-]+(?:(?:working|business|calendar)[\\s-]+)?(?:days?|weeks?|months?|years?|fortnight|giorn[oi]|gg\\b|settiman[ae]|mes[ei]|ann[oi])|fortnight)(?![\\p{L}])`, 'iu');
export const DATE = new RegExp(`\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b|\\b\\d{1,2}\\.\\d{1,2}\\.(?:19|20)\\d{2}\\b|\\b\\d{1,2}(?:st|nd|rd|th|°|º)?\\s+(?:${MONTHS})\\b|\\b(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, 'iu');
/** A word that makes any period beside it a refund term. */
export const STRONG_TERM = /\b(refunds?|refunded|money[\s-]back|warranty|rimbors\w*|recesso|restituzion\w*|garanzia)/iu;
/** A word that does so only in the same sentence. */
export const WEAK_TERM = /\b(return\b|returned|returns\s+(?:it|them|items?|your|unused)\b|cancel\w*|res[oi]\b|disdett\w*)/iu;
/** "Returns" as the thing, not as what a search does. */
export const RETURNS_NOUN = /(?:^|[.!?:]\s+|#\s+)returns\b|\b(?:the|our|your|all|free|no|of|for|on|accepts?)\s+returns\b|\breturns\s+(?:are|is|policy|must|window|period)\b|\byou\s+(?:may|can)\s+return\b|\b(?:il|un|i)\s+res[oi](?![\p{L}])/imu;

/** Code is not a statement: `echo $1` is no price. */
export const withoutCode = (text) => text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
export const sentences = (text) => text.split(/(?<=[.!?])\s+/);

/** The line a policy file declares its version on. */
export const declaredVersion = (text) => /^\s*version:\s*["']?([\w.-]*\w)/mu.exec(text)?.[1];
