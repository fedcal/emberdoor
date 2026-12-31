// Italian copy and the claim gate: honest sentences stay silent, a superlative about what is sold is asked about.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAFT_SUPERLATIVES, isBenignSuperlative } from '../lib/claim-rule.mjs';

const HONEST = [
  "L'unico modo per disdire è scrivere all'assistenza.",
  "L'unica condizione è avere un account.",
  "L'unico dato che conserviamo è l'indirizzo.",
  "L'unica cosa da fare è premere Salva.",
  'La guida raccoglie le migliori pratiche.',
  'Segui le pratiche migliori per le password.',
  'Non siamo i migliori, e va bene così.',
  'Non siamo il prodotto più veloce in ogni caso.',
  'Non è lo strumento più semplice per tutti.',
  "Non è l'unico prodotto di questo tipo.",
  'Scegli la soluzione migliore per te tra quelle elencate.',
  'Il modo migliore per iniziare è leggere la guida.',
  'La più semplice delle due opzioni è la prima.',
  'Il più delle volte basta un clic.',
  'È il momento migliore per fare il backup.',
  'Ti auguriamo il meglio.',
  'La versione più recente è disponibile da oggi.',
  'I prodotti più venduti sono in questa pagina.',
  'La risposta più completa è nel manuale.',
  "Scrivi la password più sicura che riesci a ricordare.",
  'Per la migliore resa, pulisci la lente.',
];
const CLAIMS = [
  "L'unico strumento di questo tipo.",
  "L'unica app che lo fa.",
  'Il miglior prodotto per il tuo studio.',
  'La migliore piattaforma per le scuole.',
  'La soluzione più affidabile per le aziende.',
  "L'app più semplice da usare.",
  'Il più veloce da configurare.',
  'Il migliore sul mercato.',
  'Perché non la provi? È la migliore app.',
  'Non lo diciamo noi: è il miglior software.',
  'Siamo i migliori sul mercato.',
  'Siamo le migliori.',
  'Le più affidabili sul mercato.',
  'Why not try it? The best app for you.',
];

const asks = (text) => DRAFT_SUPERLATIVES.some((re) => [...text.matchAll(re)].some((m) => !isBenignSuperlative(text, m.index, m[0].length)));

test('honest Italian sentences are not asked about, and each claim is', (t) => {
  const alarms = HONEST.filter(asks);
  t.diagnostic(`asked about ${alarms.length} of ${HONEST.length} honest sentences`);
  assert.deepEqual(alarms, []);
  assert.deepEqual(CLAIMS.filter((c) => !asks(c)), []);
});

// The corpora of an independent reader. The counts are what the rule does today, its limits included: a change of
// either number is a change of behaviour and is read, not absorbed.
const READER_ITALIAN = [
  "Seguiamo le migliori pratiche di accessibilità.",
  "Ecco la migliore immagine della giornata, scattata da un volontario.",
  "Cerchiamo la migliore data per tutti: rispondi al sondaggio.",
  "L'unico modo per disdire è scrivere a questo indirizzo.",
  "L'unica differenza è il formato del file.",
  "L'unico giorno di chiusura è il lunedì.",
  "Nella migliore delle ipotesi parte a marzo.",
  "Scegli il più semplice dei due moduli.",
  "Per il migliore risultato, stampa su carta opaca.",
  "Vi facciamo i migliori auguri di buon anno.",
  "Il più veloce tra i due corrieri arriva martedì.",
  "Non siamo la migliore scelta per tutti.",
  "Non siamo i migliori in tutto.",
  "Non pretendiamo di essere l'unica soluzione.",
  "Questo non è certo il più economico.",
  "Non è la soluzione più veloce.",
  "Quale sarà il migliore? Decidi tu.",
  "Abbiamo l'unico negozio in paese aperto la domenica.",
  "La più semplice delle domande: chi lo usa?",
  "Il corso parte lunedì.",
  "Le più avanzate non servono a tutti.",
];
const READER_ENGLISH = [
  "We follow the best practices of accessibility.",
  "The only way to cancel is to write to us.",
  "The best time to call is in the morning.",
  "Best regards, the team.",
  "We are not the only option.",
  "Choose the simplest of the two forms.",
  "We never claim to be the fastest.",
  "It is not the most secure option.",
  "This is not guaranteed.",
  "At best it saves a meeting.",
  "We compared nothing and give no ranking.",
  "The course starts on Monday.",
];
const READER_CLAIMS = [
  "L'unico strumento di questo tipo.",
  "Il migliore plugin per Claude.",
  "Il miglior software sul mercato.",
  "La piattaforma più veloce.",
  "Il più veloce da configurare.",
  "È la migliore soluzione per la tua azienda.",
  "L'app più sicura.",
  "I migliori strumenti per il tuo team.",
  "Il framework più potente.",
  "Siamo i migliori sul mercato.",
  "L'unica piattaforma che lo fa.",
  "Non lo diciamo noi: è il miglior software.",
  "Perché non la provi? È la migliore app.",
  "Non è solo un plugin: è il migliore plugin.",
  "Non perdere tempo: è la soluzione più semplice.",
];

test("the reader's corpora give the counts seen today", () => {
  assert.equal(READER_ITALIAN.filter(asks).length, 1);
  assert.equal(READER_ENGLISH.filter(asks).length, 5);
  assert.deepEqual(READER_CLAIMS.filter((c) => !asks(c)), ['I migliori strumenti per il tuo team.']);
});
