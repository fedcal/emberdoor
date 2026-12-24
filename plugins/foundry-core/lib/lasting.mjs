/**
 * Which sentences are an instruction meant to last (ROADMAP M102, decision D72). English and Italian.
 *
 * Narrow on purpose, because lib/learning.mjs writes such a sentence into memory with no review:
 *
 *  - it needs a lasting word: "always", "never", "from now on", "going forward", "sempre", "mai",
 *    "da ora in poi". A plain "don't ..." has none, however general it sounds;
 *  - that word must govern a verb of the lists below. "Never mind", "always broken" and "funziona
 *    sempre male" are remarks. The lists are closed: an unknown verb means that a person decides;
 *  - it may name no moment ("yet", "today", "the last message", "per ora"), nothing that is only on
 *    screen ("this file", "qui"), nothing that is running ("the dev server") and no single pull
 *    request or issue.
 *
 * What fails here is not lost. It stays a candidate for the `memory-curator` agent.
 */
const either = (words) => `(?:${words.trim().split(/\s+/).join('|')})`;

const EN_VERB = either(`use run write add ask check commit push force create delete remove edit change modify touch call import install keep put
  name format lint test verify validate read reply answer respond explain show include follow prefer deploy merge release publish log store save
  return throw mock disable enable rebase squash amend cite link translate document update generate make do leave print hardcode hard-code bypass
  ignore assume guess invent send sign close open restart review wrap pin quote mention list sort declare define export indent`);
const IT_VERB = either(`usa usare fai fare scrivi scrivere metti mettere esegui eseguire lancia lanciare controlla controllare verifica verificare
  rispondi rispondere chiedi chiedere aggiungi aggiungere aggiorna aggiornare crea creare cancella cancellare elimina eliminare rimuovi rimuovere
  modifica modificare cambia cambiare tocca toccare committa committare pubblica pubblicare unisci unire testa testare prova provare formatta formattare
  leggi leggere tieni tenere lascia lasciare preferisci preferire segui seguire mostra mostrare spiega spiegare passa passare installa installare
  importa importare chiama chiamare traduci tradurre documenta documentare cita citare genera generare salva salvare ignora ignorare inventa inventare
  apri aprire chiudi chiudere riavvia riavviare rivedi rivedere`);

const PLEASE = '(?:please,?\\s+)?';
const PREGO = '(?:per favore,?\\s+|per piacere,?\\s+)?';
const FROM_NOW = /^(?:please,?\s+|per favore,?\s+)?(?:from now on|going forward|da ora in poi|d'ora in poi|d'ora in avanti)\b,?\s*/i;
const LASTING = [
  new RegExp(`^${PLEASE}(?:always|never)\\s+${EN_VERB}\\s+\\S`, 'i'),
  new RegExp(`^${PREGO}${IT_VERB}\\s+sempre\\s+\\S`, 'i'),
  new RegExp(`^${PREGO}non\\s+${IT_VERB}\\s+mai\\s+\\S`, 'i'),
  new RegExp(`^${PREGO}(?:mai|sempre)\\s+${IT_VERB}\\s+\\S`, 'i'),
];
/** After "from now on" an instruction, and not news: "from now on I work from home". */
const AFTER_FROM_NOW = [
  new RegExp(`^${PLEASE}(?:always\\s+|never\\s+|do not\\s+|don't\\s+)?${EN_VERB}\\s+\\S`, 'i'),
  new RegExp(`^${PLEASE}stop\\s+\\w+ing\\s+\\S`, 'i'),
  new RegExp(`^${PREGO}(?:non\\s+)?${IT_VERB}\\s+\\S`, 'i'),
];

// `\b` knows only ASCII letters, so "così" and "finché" are closed with a lookahead.
const word = (list) => new RegExp(`(?<![\\p{L}\\p{N}])${either(list)}(?![\\p{L}\\p{N}])`, 'iu');
const OF_THE_MOMENT = [
  word('yet now today tonight tomorrow yesterday currently until till later soon meanwhile last previous next above below here there this these those'),
  /\b(?:at|for) the moment\b|\bright away\b|\bwhile (?:i|we|you)\b/i,
  new RegExp(`^${PLEASE}(?:(?:always|never|don't|do not)\\s+)?\\w+\\s+(?:that|it)\\b`, 'i'),
  word('oggi stasera stamattina stanotte domani ieri adesso ora ancora subito intanto stavolta finché poi'),
  word('quest[oaie] quel quell[oaie] quei quegli qui qua lì là così sopra sotto ultim[oaie] prossim[oaie] precedent[ei]'),
  /\b(?:per il|al) momento\b|\bfino a\b|\bpiù tardi\b|\bmentre\b/i,
  // What only this conversation knows: "the second option", "the key I gave you", "il file che ti ho mandato".
  /\bthe\s+(?:first|second|third|other|same|open|selected|highlighted|attached)\b|\bi\s+(?:asked|gave|told|said|sent|wrote|showed|mentioned|pasted|attached|named)\b/i,
  word('attual[ei] allegat[oaie] selezionat[oaie] stess[oaie]'),
  /\b(?:il|lo|la|i|gli|le)\s+(?:prim|second|terz)[oaie]\b/i,
  /\b(?:ti|vi)\s+(?:ho|avevo)\b|\bche\s+ho\b/i,
  // A day, an hour, an absence: "after Monday", "before 5 pm", "during my holiday".
  /\b(?:before|after|by|until|since)\s+(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d)/i,
  /\b(?:during|durante)\b|\b(?:prima di|dopo|entro|da)\s+(?:luned|marted|mercoled|gioved|venerd|sabato|domenica|le\s+\d|\d)/i,
  // An event of the calendar: "before the demo", "prima della demo".
  /\b(?:the|our|my|il|la|del|della|dell'|per il|per la)\s*(?:next\s+)?(?:demo|launch|release|meeting|presentation|freeze|lancio|rilascio|riunione|presentazione)\b/i,
];
const RUNNING = [
  /\b(?:the|your|my|our)\s+(?:[\w-]+\s+)?(?:server|process|job|watcher|container|simulator|emulator|session|terminal|tab|window|agents?|preview|download|upload)\b/i,
  /\b(?:il|lo|la|i|gli|le|un|una|del|dello|della)\s+(?:server|process[oi]|job|container|simulatore|sessione|terminale|scheda|finestra|agent[ei]|anteprima)\b/i,
  /\b(?:stop|kill|restart|cancel|abort|pause|resume)\s+the\b/i,
];
/** One pull request, one issue, one commit. */
const ONE_THING = /#\d+|\b(?:pr|mr|issue|ticket|pull request|merge request|commit)\s+#?\d+|\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/i;

/** True for an instruction that holds in every session, as far as its words can tell. */
export function isLasting(sentence) {
  const s = String(sentence).normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  const rest = s.replace(FROM_NOW, '');
  const instructs = rest === s ? LASTING.some((r) => r.test(s)) : AFTER_FROM_NOW.some((r) => r.test(rest));
  return instructs && ![...OF_THE_MOMENT, ...RUNNING, ONE_THING].some((r) => r.test(rest));
}
