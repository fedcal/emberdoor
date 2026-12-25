/** Sentences that a press writes in an analysis, in the language of the document. They are words like any other: a person can change them. */

/** What is empty on purpose is written, so that who reads it knows that somebody thought of it. */
export const NOTHING_TO_SAY = Object.freeze({
  en: Object.freeze({ discarded: 'No alternative was looked at.', risks: 'No risk was found.', outside: 'Nothing to keep out.', documents: 'No document to update.', questions: 'No open question.', unknown: 'Nothing that I know of.' }),
  it: Object.freeze({ discarded: 'Nessuna alternativa presa in esame.', risks: 'Nessun rischio trovato.', outside: 'Nulla da tenere fuori.', documents: 'Nessun documento da aggiornare.', questions: 'Nessuna domanda aperta.', unknown: 'Nulla che io sappia.' }),
});
/** The beginning of a proof that is not needed: the reason comes after it. */
export const NO_PROOF = Object.freeze({ en: 'None: ', it: 'Nessuna: ' });
