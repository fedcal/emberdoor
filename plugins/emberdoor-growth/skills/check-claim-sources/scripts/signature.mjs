// Emberdoor: tells a line that only says who speaks from a review, in English and Italian. Apache-2.0. Pure functions.
//
// Closed lists, on purpose. A line is a signature only when every word of it is known here or is a name in capitals,
// and it holds a role. One unknown word in small letters, or one word of praise, and it is judged as a review.

const list = (text) => text.trim().split(/\s+/);

const ROLES = new RegExp(`^(?:${list(`
  (?:co-?)?(?:owner|founder)s? ceo cto cfo coo cmo cio vp (?:vice-?)?president director head manager lead chief officer partner nurse doctor teacher engineer
  developer designer architect lawyer chef baker cook student professor researcher consultant analyst editor writer journalist
  photographer assistant coordinator administrator accountant secretary mayor farmer driver technician plumber electrician carpenter
  hairdresser operator supervisor buyer volunteer (?:customer|client)s?
  (?:co-?)?(?:titolar[ei]|fondator[ei]|fondatrice) direttor[ei] direttrice responsabil[ei] (?:vice-?)?presidente amministrat(?:ore|rice) infermier[aei] medico
  dottor(?:e|essa)? maestr[oa] insegnante professor(?:e|essa) ingegnere architett[oa] avvocat[oa] cuoc[oa] fornai[oa] studente studentessa impiegat[oa]
  commerciante negoziante parrucchier[ea] ricercat(?:ore|rice) consulente client[ei] sviluppat(?:ore|rice) geometra ragionier[ea] segretari[oa] sindac[oa] pensionat[oa]
`).join('|')})$`, 'i');

// What stands round a role: the kind of work, the kind of place, the company's legal form, a time.
const ROUND = new Set(list(`
  vice senior junior deputy general managing executive former retired account project software sales marketing engineering operations finance product design support procurement purchasing
  research development communications logistics education technology security human resources school hospital university office company bar restaurant hotel
  shop studio clinic city town years review reviews
  acquisti vendite commerciale produzione ufficio tecnico comunicazione amministrazione risorse umane logistica generale delegato delegata sanitario sanitaria scolastico
  famiglia ospedale scuola università ristorante albergo negozio azienda clinica farmacia zona quartiere elementare elementari anni vent trent quarant recensione recensioni
  inc corp ltd llc plc gmbh srl spa snc sas
  gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre
`));

const LINKS = new Set(list(`
  of at the a an and in from since on by via van von der den de la le du dos das bin
  di del della dello dell dei delle degli al allo alla all ai alle agli da dal dalla dall dalle in nel nella nell su sul sulla il lo l i gli un una e ed
`));

// Words that no signature holds, in capitals either: praise, and whoever speaks of himself.
const SPEAKS = new RegExp(`^(?:${list(`
  best better great good nice kind kindest lovely love[ds]? loving amazing awesome excellent excellence superb perfect(?:ly)? wonderful fantastic brilliant outstanding incredible beautiful delicious
  friendly happy honest real really simply truly very so such ever never always every everyone everything nobody only most more top first number favou?rite thanks? recommend(?:ed|s)? trust(?:ed|s)?
  worth must highly absolutely definitely totally impressed satisfied loyal wow bravo i me my mine we our ours us you your he his she her they their it its this that these those
  is are was were be been am has have had do does did will would can could should makes? made gives? gave keeps? loves? bakes? works? feels?
  miglior[ei]? ottim[oaie] buon[oaie]? buonissim[oaie] bell[oaie]? bellissim[oaie] brav[oaie] bravissim[oaie] gentil[ei] gentilissim[oaie] fantastic[oaie] eccellent[ei] perfett[oaie] felic[ei]
  straordinari[oaie] splendid[oaie] incredibil[ei] unic[oaie] grazie consigli(?:o|amo|ato|atissimo) sempre mai molto davvero tutt[oaie] ogni solo prim[oaie] numero più io mi noi ci nostr[oaie] mi[oa] miei mie suo sua
  è sono era siamo ha ho hanno abbiamo fa fanno
`).join('|')})$`, 'iu');

const NAME = /^\p{Lu}[\p{L}\p{N}.&-]*$/u;
const CAPITALS = /^\p{Lu}{2,4}$/u;
const NUMBER = /^\d{1,4}\+?$/;
const LONGEST = 160;

/** Whether a line only says who speaks: names, a role, where and since when. */
export function isSignature(line) {
  if (line.length > LONGEST || /[!?…:;"“”«»]/.test(line)) return false;
  let role = false;
  let names = 0;
  let seen = 0;
  // What a word follows: a separator, a link, a name, or a role in capitals. A name never follows the last one:
  // "Owner, Bar Roma" says who, "Owner Makes Bread" says something else.
  let after = 'break';
  for (const piece of line.replace(/[,|()—–]/g, ' , ').replace(/['’]/g, ' ').split(/\s+/).filter(Boolean)) {
    const word = piece.replace(/^\.+|\.+$/g, '');
    const small = word.toLowerCase();
    const capital = /^\p{Lu}/u.test(word);
    if (/^[,&-]?$/.test(word)) {
      // One word in capitals at the start is an opinion as often as a name: "Reliable, plumber in Bari."
      if (after === 'name' && seen === 1) return false;
      after = 'break';
      names = 0;
    } else if (SPEAKS.test(word) && word !== 'IT') return false;
    else if (ROLES.test(word)) {
      // "Judith Black, nurse" is a person. "Truly Skilled nurse" is an opinion, and nothing tells it from "Judith Black nurse".
      if (after === 'name') return false;
      role = true;
      after = capital && !CAPITALS.test(word) ? 'title' : 'role';
      names = 0;
    } else if (LINKS.has(small)) {
      // In capitals only where a line begins: "In The Whole Country" is a sentence dressed as a title.
      if (capital && after !== 'break') return false;
      after = 'link';
      names = 0;
    } else if (ROUND.has(small) || NUMBER.test(word)) after = after === 'title' ? 'title' : 'role';
    else if (NAME.test(word) && after !== 'title' && names < 4) {
      after = 'name';
      names += 1;
    } else return false;
    if (after !== 'break') seen += 1;
  }
  return role;
}
