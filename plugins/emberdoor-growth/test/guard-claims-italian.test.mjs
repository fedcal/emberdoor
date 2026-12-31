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
