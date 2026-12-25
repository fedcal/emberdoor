/**
 * The named entities that are read, each with the capitals that the HTML standard gives it; any other name is shown as
 * it is written. Data only: the parser and the check share it.
 */
export const NAMED = Object.freeze({
  amp: '&', AMP: '&', lt: '<', LT: '<', gt: '>', GT: '>', quot: '"', QUOT: '"', apos: "'", nbsp: '\u00a0', colon: ':', sol: '/', period: '.', num: '#',
  lpar: '(', rpar: ')', Tab: '\t', NewLine: '\n', hellip: '…', mdash: '—', ndash: '–', copy: '©', COPY: '©', rarr: '→', larr: '←', times: '×',
});
