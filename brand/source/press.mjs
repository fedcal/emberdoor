/**
 * The press sheet, in English and Italian: one text for the "Press and media" page of the site and for the
 * sheets inside the kit. Figures are never typed here: they arrive in `facts`, read from the repository.
 */
import { BRAND, COPPER, FONT, LINKS, SLATE } from './brand.mjs';
import { MARK } from './marks.mjs';

/** The day a person last read these texts against what the project does. */
export const REVIEWED = '2026-12-24';
/** The day the maintainer approved these texts, the terms of use included. A change of meaning needs a new yes. */
export const APPROVED = '2027-01-01';
/** Megabytes of the zip, rounded. The generator refuses to publish a zip that weighs something else. */
export const ZIP_MB = 10;
/**
 * What only the maintainer can supply. `undefined`: still waiting. `null`: left out on purpose, the line
 * disappears. Otherwise a text for each language: { en: '…', it: '…' }.
 */
export const SUPPLIED = Object.freeze({
  contact: { en: 'info@federicocalo.dev', it: 'info@federicocalo.dev' },
  biography: {
    en: 'Federico Calò is a software developer based in Soleto, Salento, Italy. He graduated in Computer Science at the University of Bari Aldo Moro in July 2024. In his free time he runs services and projects of his own: custom software, training, consulting and IT support.',
    it: 'Federico Calò è uno sviluppatore software di Soleto, nel Salento. Si è laureato in Informatica all’Università degli Studi di Bari Aldo Moro nel luglio 2024. Nel tempo libero segue servizi e progetti propri: software su misura, formazione, consulenza e assistenza informatica.',
  },
  photo: null,
  screens: undefined,
});
export const waiting = () => Object.keys(SUPPLIED).filter((k) => SUPPLIED[k] === undefined);

/** The app cannot run the checks of this version of the plugin, nor of the ones before. */
const APP_NEEDS_MORE_THAN = '0.3.4';
const CODE = `https://${LINKS.code}`;
const SITE = `https://${LINKS.site}`;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
/** Free space is the width of the ball; the ball is a part of the 32 units of the tile. */
const CLEAR = Math.round((32 / (MARK.ball.r * 2)) * 10) / 10;
if (CLEAR !== 4) throw new Error('the ball is no longer a quarter of the tile: rewrite the rule on free space');
/** Smallest sizes on a screen, in pixels, looked at one by one. */
export const SMALLEST = Object.freeze({ icon: 16, symbol: 32, horizontal: 32, vertical: 72 });

export const DESCRIPTIONS = Object.freeze({
  en: {
    line: '{name} is an open source framework for Claude Code: some rules are checks that run when the agent acts, not sentences in a file.',
    short: '{name} is an open source framework for Claude Code. Some rules are checks that run when the agent acts: one refuses “all tests pass” when no test, build or lint succeeded in that turn. Not a sandbox. Desktop app: a first version, {state}. Free.',
    long: 'Writing “never force-push” in the instructions of a coding agent is advice, not a rule. {name} is an open source framework for Claude Code in which some rules are checks that run before or after the agent acts. One refuses a forced push written in a form it recognises. Another refuses an answer with certain English phrases, such as “all tests pass”, when no test, build or lint succeeded in that turn. Another validates the handoffs between agents. Its desktop app is a first version, {state}: it opens a project, shows what is installed and keeps the configuration locally. It does not give agents work, and its approvals are a demo with invented data. The checks are not a sandbox and do not see everything. Whether {name} improves a project has not been measured. Free under Apache-2.0, made by one person with AI help, not affiliated with Anthropic.',
  },
  it: {
    line: '{name} è un framework open source per Claude Code: alcune regole sono controlli che girano quando l’agente agisce, non frasi in un file.',
    short: '{name} è un framework open source per Claude Code. Alcune regole sono controlli che girano quando l’agente agisce: uno rifiuta “all tests pass” se nel turno nessun test, build o lint è riuscito. Non è una sandbox. App desktop: prima versione, {state}. Gratis.',
    long: 'Scrivere «mai push forzati» nelle istruzioni di un agente è un consiglio, non una regola. {name} è un framework open source per Claude Code in cui alcune regole sono controlli che girano prima o dopo l’azione dell’agente. Uno rifiuta un push forzato scritto in una forma che riconosce. Un altro rifiuta la risposta con una di poche frasi inglesi, come “all tests pass”, se nel turno nessun test, build o lint è riuscito. Un altro controlla i passaggi di consegne tra agenti. L’app desktop è una prima versione, {state}: apre un progetto, mostra che cosa è installato e tiene la configurazione sul computer. Non assegna lavoro agli agenti, e le approvazioni sono una demo con dati inventati. I controlli non sono una sandbox né vedono tutto. Non è stato misurato se {name} migliora un progetto. Gratis (Apache-2.0), fatto da una persona con l’aiuto dell’IA, indipendente da Anthropic.',
  },
});

/** Whether the app can be downloaded, in the descriptions. */
const STATE = { en: BRAND.download ? 'for Linux and Windows' : 'not yet downloadable', it: BRAND.download ? 'per Linux e Windows' : 'non ancora scaricabile' };
/** Puts the name, and the state of the app, in a text. */
export const named = (s, lang) => s.replaceAll('{name}', BRAND.name).replaceAll('{state}', STATE[lang]);
const day = (lang, iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).replaceAll(' ', '\u00a0');
const src = (file) => `[\`${file}\`](${CODE}/blob/main/${file})`;
const COLOURS = [[COPPER[500], 'copper'], [COPPER[400], 'ball'], [COPPER[300], 'accent'], [SLATE[900], 'dark'], [SLATE[50], 'light']];

const TEXT = {
  en: (f, d) => ({
    title: 'Press and media',
    description: 'Descriptions, checked facts, answers and the logo of {name}, with the rules for using them.',
    todo: 'To be supplied by the maintainer.',
    intro: `For anyone who writes, talks or makes a video about ${BRAND.name}. Every text on this page can be copied as it is.`,
    download: ['Download the kit', `[Download the kit](${SITE}/press/brand-kit.zip), a zip of about ${ZIP_MB} MB: logos, app icons, images for social media, pieces for a video, the font and this sheet. File names are in Italian: *su scuro* means “for a dark background”, *su chiaro* “for a light background”, *nero* black, *bianco* white.`,
      ['Folder', 'What is inside'], [['logo/', 'horizontal, vertical, symbol alone. SVG and PNG'], ['app-icons/', 'the app icon for Linux, macOS and Windows'], ['tray/', 'the small one-colour icon for the system bar'], ['web/', 'browser icon and profile picture'], ['social/', 'images for LinkedIn, GitHub, YouTube and link previews, in Italian and English'], ['video/', 'title cards in Italian, animated logo, subtitle style'], ['fonts/', 'Sora, with its licence'], ['press/', 'this sheet, to read offline']]],
    say: ['Descriptions', 'In one line', 'In 50 words', 'In 150 words'],
    facts: ['Facts', 'Each figure is read from the repository when this page is made.', ['Fact', 'Value', 'Date', 'Source'], [
      ['Latest version of the framework', `${f.version}, before 1.0`, d(f.released), src('CHANGELOG.md')],
      ['Licence', 'Apache-2.0', d(f.released), src('LICENSE')],
      ['Plugins', `${f.plugins}`, d(f.pluginsOn), src('.claude-plugin/marketplace.json')],
      ['Checks on what the agent does', `${f.gates}`, d(f.gatesOn), `[list of the checks](${SITE}/en/reference/gates/)`],
      ['Automatic tests', `${f.tests.passed} passed, ${f.tests.failed} failed, on ${f.tests.platform}`, d(f.tests.date), src('site/scripts/data/test-count.json')],
      ['Works with', 'Claude Code only', d(REVIEWED), src('README.md')],
      ['Desktop app', BRAND.download ? `First preview: on Linux from the [releases page](${BRAND.download}), on Windows from the Microsoft Store. Mac later.` : 'First version. No package to download yet: Linux and Windows are planned first, Mac later. So far it has been tried by automatic tests on Linux, Windows and Mac.', d(REVIEWED), src('desktop/README.md')],
    ], `The tests show that the checks do what they are written for, not that projects turn out better.`],
    does: ['What it does, and what it does not do', '**The framework** does this today:', ['refuses a forced push written in a form it recognises; one hidden behind a variable or an alias can pass;', 'refuses a write holding a secret in a format it knows, when the content is visible in the write or the command;', 'refuses an answer that uses one of a short list of English phrases, such as "all tests pass", if no test, build or lint run succeeded in that turn;', 'validates the format of the handoffs between agents.'],
      `**${BRAND.desktop}, the app**, opens a project, shows what is installed, keeps the configuration on the computer and runs the checks of the framework.${f.version === APP_NEEDS_MORE_THAN ? ` The checks need a plugin newer than ${f.version}, the latest one released: they will work from the next version.` : ''}`, 'What they do **not** do:', ['the app does not give agents work or manage releases; the approvals are a demo with invented data;', 'the framework does not turn the text of your `CLAUDE.md` into rules;', `the checks are not a sandbox and do not see everything: [the limits are written down](${SITE}/en/start/limits/);`, 'nobody has measured yet whether they improve the result of a project.'], 'The app does not contain Claude Code. If you have it installed, a button opens your Claude Code in a terminal, in the project’s folder: it opens only when you press the button, and the app sends it no message. To show what is installed, the app also runs two commands of Claude Code, one for its version and one for its list of plugins.'],
    who: ['Who makes it', `Created by [federicocalo.dev](https://federicocalo.dev/en/), with AI help. One person maintains it, and [the project is open to contributors](${SITE}/en/project/contributing/).`, { contact: 'Press contact', biography: 'Short biography', photo: 'Photo' }],
    screens: ['Pictures of the app', 'Every picture shows the real app. The projects and names inside it are examples.'],
    marks: ['The logo', 'A door in the shape of an arch, with a glowing ball on its threshold: the rules, and the person who decides. The framework and the desktop app have the same logo.', ['Symbol for dark backgrounds', 'Symbol for light backgrounds'], 'Use each version only on the backgrounds listed in `brand/backgrounds.json`: any other has not been measured.'],
    space: ['Space and size', ['**Free space:** on every side, at least a quarter of the height of the symbol. It is the width of the ball.', `**Smallest size on a screen:** symbol ${SMALLEST.symbol} px, horizontal logo ${SMALLEST.horizontal} px high, vertical logo ${SMALLEST.vertical} px high.`, `**Smaller than ${SMALLEST.symbol} px:** use the files in \`app-icons/\` and \`tray/\`, drawn for that, down to ${SMALLEST.icon} px.`, '**Print:** use the SVG files. No print has been tried yet.']],
    colours: ['Colours', ['Colour', 'Hex', 'RGB', 'Where'], { copper: ['Copper', 'the ball on a light background'], ball: ['Light copper', 'the ball on a dark background'], accent: ['Pale copper', 'links and small words on dark'], dark: ['Slate', 'dark background'], light: ['Light grey', 'light background'] }],
    font: ['Font', `[${FONT.family}](https://github.com/sora-xor/sora-font), free under the SIL Open Font License 1.1. It is in the kit, with its licence. In the logos the letters are shapes: you do not need to install it.`],
    dont: ['Please do not', ['redraw, recolour, stretch or tilt a logo, or add shadows and effects to it;', 'use the version for dark backgrounds on a light one, or the other way round;', 'make a logo of your own from this one, or use it as the icon of another product;', 'put it beside the logo of another company in a way that suggests a partnership.']],
    terms: ['Terms of use', `You can use names, logos and images of this kit, without asking, to talk about the project: articles, videos, lessons, talks, lists of tools. You can also say that something works with ${BRAND.name}, if it is true.`,
      `Ask first, in the [Discussions](${CODE}/discussions), if you want them on something you sell, or in the name of a product or service. If you publish a changed version of the code as your own product, give it a name and a logo of its own.`,
      `Never suggest that the project made, approved or pays for your work if it did not. The licence of the code, Apache-2.0, does not give permission to use the names (section 6 of the ${src('LICENSE')}).`],
    apart: ['Independence', `${BRAND.name} is an independent open source project. It is not affiliated with, endorsed by, or sponsored by Anthropic. “Claude” and “Claude Code” are trademarks of Anthropic, PBC, used here only to identify the tool ${BRAND.name} extends.`],
    qa: ['Questions and answers', [
      ['Is it free?', 'Yes, it is open source. Claude Code is a separate product: you use it with your own account and pay its supplier.'],
      ['Is it not enough to write the rules in CLAUDE.md?', `That is text the model can ignore. The checks are programs that run on the action. ${BRAND.name} does not turn that text into rules, though: it applies its own.`],
      ['Does it make an agent safe?', 'No. The checks read the text of a command and do not see everything. For real isolation you need a container or a virtual machine.'],
      ['Does it send data anywhere?', `The app needs no account and sends nothing about you or your projects. To look for a newer version, a copy downloaded from GitHub asks the project’s site, which sees your internet address; you can switch this off. ${BRAND.name} has no telemetry. Claude Code follows the terms of its supplier.`],
      ['Does it work with other agents?', 'Not today: it is built for Claude Code.'],
      ['Does it make code better?', 'It has not been measured, so the project does not claim it.'],
      ['I found a security problem. Where do I write?', `Not in public: follow [the security page](${SITE}/en/project/security/).`]]],
  }),
  it: (f, d) => ({
    title: 'Press e media',
    description: 'Descrizioni, dati verificati, risposte e logo di {name}, framework e app desktop, con le regole per usarlo.',
    todo: 'Da completare: lo fornisce il maintainer.',
    intro: `Per chi scrive, parla o fa un video su ${BRAND.name}. Ogni testo di questa pagina si può copiare così com’è.`,
    download: ['Scarica il kit', `[Scarica il kit](${SITE}/press/brand-kit.zip), uno zip di circa ${ZIP_MB} MB: loghi, icone dell’app, immagini per i social, pezzi per un video, il carattere e questa scheda.`,
      ['Cartella', 'Che cosa contiene'], [['logo/', 'orizzontale, verticale, solo simbolo. SVG e PNG'], ['app-icons/', 'l’icona dell’app per Linux, macOS e Windows'], ['tray/', 'l’icona piccola a un colore per la barra di sistema'], ['web/', 'icona del browser e foto profilo'], ['social/', 'immagini per LinkedIn, GitHub, YouTube e anteprime dei link, in italiano e in inglese'], ['video/', 'cartelli in italiano, logo animato, stile dei sottotitoli'], ['fonts/', 'Sora, con la sua licenza'], ['press/', 'questa scheda, da leggere senza rete']]],
    say: ['Descrizioni', 'In una riga', 'In 50 parole', 'In 150 parole'],
    facts: ['I dati', 'Ogni numero è letto dal repository quando la pagina viene generata.', ['Dato', 'Valore', 'Data', 'Fonte'], [
      ['Ultima versione del framework', `${f.version}, prima della 1.0`, d(f.released), src('CHANGELOG.md')],
      ['Licenza', 'Apache-2.0', d(f.released), src('LICENSE')],
      ['Plugin', `${f.plugins}`, d(f.pluginsOn), src('.claude-plugin/marketplace.json')],
      ['Controlli su ciò che fa l’agente', `${f.gates}`, d(f.gatesOn), `[elenco dei controlli](${SITE}/it/reference/gates/)`],
      ['Test automatici', `${f.tests.passed} superati, ${f.tests.failed} falliti, su ${f.tests.platform}`, d(f.tests.date), src('site/scripts/data/test-count.json')],
      ['Funziona con', 'solo Claude Code', d(REVIEWED), src('README.md')],
      ['App desktop', BRAND.download ? `Prima anteprima: su Linux dalla [pagina dei rilasci](${BRAND.download}), su Windows dal Microsoft Store. Mac più avanti.` : 'Prima versione. Non c’è ancora un pacchetto da scaricare: sono previsti prima Linux e Windows, poi Mac. Finora è stata provata con prove automatiche su Linux, Windows e Mac.', d(REVIEWED), src('desktop/README.md')],
    ], 'I test mostrano che i controlli fanno quello per cui sono scritti, non che i progetti vengano meglio.'],
    does: ['Che cosa fa e che cosa non fa', '**Il framework** oggi fa questo:', ['rifiuta un push forzato scritto in una forma che riconosce; uno nascosto dietro una variabile o un alias può passare;', 'rifiuta una scrittura che contiene un segreto in un formato che conosce, quando il contenuto si vede nella scrittura o nel comando;', 'rifiuta la risposta che usa una frase di un breve elenco in inglese, come "all tests pass", se in quel turno nessun test, build o lint è riuscito;', 'controlla il formato dei passaggi di consegne tra agenti.'],
      `**${BRAND.desktop}, l’app**, apre un progetto, mostra che cosa è installato, tiene la configurazione sul computer e lancia i controlli del framework.${f.version === APP_NEEDS_MORE_THAN ? ` I controlli chiedono un plugin più recente della ${f.version}, l’ultima uscita: funzioneranno dalla prossima versione.` : ''}`, 'Che cosa **non** fanno:', ['l’app non assegna lavoro agli agenti e non gestisce il rilascio; le approvazioni sono una demo con dati inventati;', 'il framework non trasforma il testo del tuo `CLAUDE.md` in regole;', `i controlli non sono una sandbox e non vedono tutto: [i limiti sono scritti](${SITE}/it/start/limits/);`, 'nessuno ha ancora misurato se migliorano il risultato di un progetto.'], 'L’app non contiene Claude Code. Se lo hai installato, un pulsante apre il tuo Claude Code in un terminale, nella cartella del progetto: si apre solo quando premi il pulsante, e l’app non gli manda nessun messaggio. Per mostrare che cosa è installato, l’app esegue anche due comandi di Claude Code, uno per la versione e uno per l’elenco dei plugin.'],
    who: ['Chi lo fa', `Creato da [federicocalo.dev](https://federicocalo.dev/it/), con l’aiuto dell’IA. Lo mantiene una persona, e [il progetto è aperto a chi vuole contribuire](${SITE}/it/project/contributing/).`, { contact: 'Contatto per la stampa', biography: 'Breve biografia', photo: 'Foto' }],
    screens: ['Immagini dell’app', 'Ogni immagine mostra l’app vera. I progetti e i nomi che si vedono sono esempi.'],
    marks: ['Il logo', 'Una porta ad arco, con una sfera accesa sulla soglia: le regole, e la persona che decide. Il framework e l’app desktop hanno lo stesso logo.', ['Simbolo per fondi scuri', 'Simbolo per fondi chiari'], 'Usa ogni versione solo sugli sfondi elencati in `brand/backgrounds.json`: gli altri non sono stati misurati.'],
    space: ['Spazio e misure', ['**Spazio libero:** su ogni lato, almeno un quarto dell’altezza del simbolo. È la larghezza della sfera.', `**Misura minima sullo schermo:** simbolo ${SMALLEST.symbol} px, logo orizzontale alto ${SMALLEST.horizontal} px, logo verticale alto ${SMALLEST.vertical} px.`, `**Sotto i ${SMALLEST.symbol} px:** usa i file in \`app-icons/\` e \`tray/\`, disegnati apposta, fino a ${SMALLEST.icon} px.`, '**Stampa:** usa i file SVG. Nessuna stampa è stata ancora provata.']],
    colours: ['Colori', ['Colore', 'Hex', 'RGB', 'Dove'], { copper: ['Rame', 'la sfera su fondo chiaro'], ball: ['Rame chiaro', 'la sfera su fondo scuro'], accent: ['Rame pallido', 'link e parole piccole su scuro'], dark: ['Ardesia', 'fondo scuro'], light: ['Grigio chiaro', 'fondo chiaro'] }],
    font: ['Carattere', `[${FONT.family}](https://github.com/sora-xor/sora-font), gratuito con licenza SIL Open Font License 1.1. È nel kit, con la sua licenza. Nei loghi le lettere sono forme: non serve installarlo.`],
    dont: ['Per favore, non', ['ridisegnare, ricolorare, allungare o inclinare un logo, né aggiungere ombre o effetti;', 'usare la versione per fondi scuri su un fondo chiaro, o il contrario;', 'ricavare un tuo logo da questo, o usarlo come icona di un altro prodotto;', 'metterlo accanto al logo di un’altra azienda in modo da far pensare a una collaborazione.']],
    terms: ['Condizioni d’uso', `Puoi usare nomi, loghi e immagini di questo kit, senza chiedere, per parlare del progetto: articoli, video, lezioni, interventi, elenchi di strumenti. Puoi anche dire che qualcosa funziona con ${BRAND.name}, se è vero.`,
      `Chiedi prima, nelle [Discussions](${CODE}/discussions), se li vuoi su qualcosa che vendi, o nel nome di un prodotto o di un servizio. Se pubblichi una versione modificata del codice come prodotto tuo, dalle un nome e un logo suoi.`,
      `Non far mai credere che il progetto abbia fatto, approvato o pagato il tuo lavoro, se non è così. La licenza del codice, Apache-2.0, non dà il permesso di usare i nomi (sezione 6 della ${src('LICENSE')}).`],
    apart: ['Indipendenza', `${BRAND.name} è un progetto open source indipendente. Non è affiliato ad Anthropic, né approvato o sponsorizzato da Anthropic. «Claude» e «Claude Code» sono marchi di Anthropic, PBC, usati qui solo per indicare lo strumento che ${BRAND.name} estende.`],
    qa: ['Domande e risposte', [
      ['È gratis?', 'Sì, è open source. Claude Code è un prodotto a parte: lo usi con il tuo account e lo paghi al suo fornitore.'],
      ['Non basta scrivere le regole in CLAUDE.md?', `Quello è testo che il modello può ignorare. I controlli sono programmi che girano sull’azione. ${BRAND.name} però non trasforma quel testo in regole: applica le sue.`],
      ['Rende sicuro un agente?', 'No. I controlli leggono il testo di un comando e non vedono tutto. Per un isolamento vero serve un container o una macchina virtuale.'],
      ['Manda dati da qualche parte?', `L’app non richiede un account e non invia nulla su di te o sui tuoi progetti. Per cercare una versione nuova, la copia scaricata da GitHub interroga il sito del progetto, che vede il tuo indirizzo internet; puoi spegnerlo. ${BRAND.name} non ha telemetria. Claude Code segue le condizioni del suo fornitore.`],
      ['Funziona con altri agenti?', 'Oggi no: è fatto per Claude Code.'],
      ['Migliora il codice?', 'Non è stato misurato, quindi il progetto non lo promette.'],
      ['Ho trovato un problema di sicurezza. Dove scrivo?', `Non in pubblico: segui [la pagina sulla sicurezza](${SITE}/it/project/security/).`]]],
  }),
};

/**
 * The sheet as plain blocks: { h2 }, { h3 }, { p }, { quote }, { list }, { table: [head, rows] }, { marks }.
 * Inline marks in the strings: **strong**, *emphasis*, `code`, [text](address).
 */
export function sheet(lang, facts) {
  const t = TEXT[lang](facts, (iso) => day(lang, iso)); const say = DESCRIPTIONS[lang]; const app = (s) => named(s, lang);
  const own = Object.entries(t.who[2]).filter(([k]) => SUPPLIED[k] !== null).map(([k, label]) => `**${label}:** ${SUPPLIED[k]?.[lang] ?? t.todo}`);
  const screens = SUPPLIED.screens === null ? [] : [{ h2: t.screens[0] }, { p: t.screens[1] }, { p: SUPPLIED.screens?.[lang] ?? t.todo }];
  const colours = COLOURS.map(([hex, key]) => [t.colours[2][key][0], `\`${hex}\``, rgb(hex), t.colours[2][key][1]]);
  return { title: t.title, description: named(t.description, lang), reviewed: REVIEWED, draft: waiting().length > 0, blocks: [
    { p: t.intro },
    { h2: t.say[0] }, { h3: t.say[1] }, { quote: app(say.line) }, { h3: t.say[2] }, { quote: app(say.short) }, { h3: t.say[3] }, { quote: app(say.long) },
    { h2: t.download[0] }, { p: t.download[1] }, { table: [t.download[2], t.download[3].map(([a, b]) => [`\`${a}\``, b])] },
    { h2: t.facts[0] }, { p: t.facts[1] }, { table: [t.facts[2], t.facts[3]] }, { p: t.facts[4] },
    { h2: t.does[0] }, { p: t.does[1] }, { list: t.does[2] }, { p: t.does[3] }, { p: t.does[4] }, { list: t.does[5] }, { p: t.does[6] },
    { h2: t.who[0] }, { p: t.who[1] }, ...(own.length ? [{ list: own }] : []), ...screens,
    { h2: t.qa[0] }, ...t.qa[1].flatMap(([q, a]) => [{ h3: q }, { p: a }]),
    { h2: t.marks[0] }, { p: t.marks[1] }, { marks: t.marks[2] }, { p: t.marks[3] },
    { h3: t.space[0] }, { list: t.space[1] }, { h3: t.colours[0] }, { table: [t.colours[1], colours] }, { h3: t.font[0] }, { p: t.font[1] }, { h3: t.dont[0] }, { list: t.dont[1] },
    { h2: t.terms[0] }, ...t.terms.slice(1).map((p) => ({ p })), { h2: t.apart[0] }, { p: t.apart[1] },
  ] };
}
