---
title: emberdoor-growth
description: "Tutto ciò che sta attorno al progetto: posizionamento, lancio, pubblico, narrativa per i finanziatori, reputazione personale e ricerca di collaboratori."
sidebar:
  order: 7.5
last_reviewed: "2026-12-08"
---

Costruire il prodotto è la parte che Emberdoor copriva già. `emberdoor-growth` copre il resto: decidere per
chi è il progetto e che cosa afferma, lanciarlo senza fingere, tenere un pubblico, chiedere denaro
al tipo giusto di finanziatore, essere trovabile dalle persone che contano e trovare quelle con cui
lavorare.

È la verticale con la tentazione più forte di inventare, quindi è quella con i vincoli più stretti.
Nessun agente qui può affermare le regole correnti di una piattaforma, una soglia di follower, l'importo
tipico investito da un fondo, la scadenza di un acceleratore, un benchmark di conversione o il
«momento migliore per pubblicare»: sono tutte cose che scadono e nessuna è verificabile dal tuo
repository. Ogni fatto del genere viene recuperato a runtime dalla sua fonte e marcato con la data
del controllo, oppure non compare.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-growth@emberdoor
/plugin enable emberdoor-growth@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Una landing page mostra numeri, citazioni, loghi o voti e nessuno sa dire da dove venga ciascuno ([guida](/it/how-to/check-a-page/)).
- Il progetto funziona e nessuno sa che esiste.
- La descrizione che ne dai potrebbe descrivere altri tre progetti, e due persone del team non
  rispondono allo stesso modo alla domanda «per chi è».
- Si sta discutendo una data di lancio e nessuno ha messo per iscritto che cosa conterebbe come
  «è andata bene».
- Stai per avvicinare un finanziatore, o è aperto un bando, e la presentazione non è mai stata
  messa alla prova da qualcuno disposto a dire di no.
- Il tuo lavoro migliore è invisibile, coperto da NDA o dentro un repository privato — e devi
  risultare credibile lo stesso.
- Il progetto è diventato troppo grande per una persona sola.

## Quando non usarlo

- Non scrive il tuo modello finanziario. Proiezioni, unit economics, break-even, VAN/TIR e TCO
  appartengono a `emberdoor-economics`. Growth scrive l'argomento; economics scrive i numeri.
- Non fa l'amministrazione dei bandi — moduli di ammissibilità, tabelle di budget, timesheet,
  rendicontazione dei milestone. Quello è `emberdoor-economics:funding-analyst`. Growth si occupa del
  targeting e della narrativa.
- Non gestisce il funnel dei contributori dentro un repository open source, non scrive CONTRIBUTING
  e non fa triage delle issue. Quello è `emberdoor-oss`. Growth porta le persone al progetto;
  `emberdoor-oss` governa ciò che accade una volta arrivate.
- Non dà consulenza legale. Consenso al marketing, GDPR per una lista di contatti, diritto della
  pubblicità, disclosure delle sponsorizzazioni, contratti e cessione di proprietà intellettuale
  vanno tutti a `emberdoor-legal`.
- Non ti aiuterà a fingere nulla. Testimonianze inventate, loghi di chi non è un utente, conteggi
  di utenti mai contati, scarsità fabbricata e liste di contatti raccolte con scraping sono rifiutati per nome,
  non riscritti in una forma più presentabile.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `audience-builder` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `collaborator-scout` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `fundraising-strategist` | `opus` | `high` | 70 | tutti gli strumenti | memory: project |
| `launch-strategist` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `personal-brand-strategist` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `positioning-strategist` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `audience-builder` | Use when a project needs recurring attention over months, when a publishing schedule was set and then missed, when someone proposes a daily posting cadence, or when nobody can say which metric would prove the publishing is working. Do not use for a multi-channel marketing budget (marketing-planner), sorting site-check findings (search-analyst), launch timing, positioning, the in-repository contributor funnel, or the legal specifics of consent. | `plan.v1` → `.emberdoor/blackboard/<wave>/audience-builder.json` |
| `collaborator-scout` | Use when a project needs a co-founder, co-maintainer, co-author, contractor or research partner, when a collaboration is stalling on unstated expectations, or when someone is about to send outreach. Do not use for the contributor funnel inside a repository, for a project's governance model, for contracts or IP assignment, or for compensation modelling. | `plan.v1` → `.emberdoor/blackboard/<wave>/collaborator-scout.json` |
| `fundraising-strategist` | Use when someone asks whether to raise, how much, from whom, what to put in a deck or data room, how to reach investors, or why a round is not converting. Never names a fund, cheque size, valuation or deadline from memory. Do not use to build the financial model, to run grant administration, or to rule on securities, solicitation or data-protection law. | `review.v1` → `.emberdoor/blackboard/<wave>/fundraising-strategist.json` |
| `launch-strategist` | Use when a project, release, paper, product or side project is about to be shown to people outside the team, or when a previous launch landed flat and the cause is disputed. Do not use to write the positioning, to produce revenue or cost projections, or to run the contributor funnel inside the repository. | `plan.v1` → `.emberdoor/blackboard/<wave>/launch-strategist.json` |
| `personal-brand-strategist` | Use when someone needs to be taken seriously by employers, collaborators, funders or conference committees, when a profile or portfolio no longer matches the work, before applying or submitting a talk, or when self-promotion feels dishonest and the honest version needs writing. Do not use to position a project rather than a person, to write the CV or bio prose itself, to build a contact list or send outreach, or to make a claim survive scrutiny that the evidence does not support. | `review.v1` → `.emberdoor/blackboard/<wave>/personal-brand-strategist.json` |
| `positioning-strategist` | Use before a landing page, a launch plan, a README rewrite, a pitch deck or a funding narrative is written, when two people on the project describe it differently, or when the current description would be equally true of three competitors. Do not use to write the copy itself, to pick channels, or to produce financial projections. | `adr.v1` → `.emberdoor/blackboard/<wave>/positioning-strategist.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-personal-brand` | `/emberdoor-growth:audit-personal-brand [--for hiring\|clients\|collaborators\|speaking]` | `/emberdoor-growth:audit-personal-brand --for speaking` |
| `build-audience` | `/emberdoor-growth:build-audience [--hours-per-week N] [--horizon 12w] [--no-list]` | `/emberdoor-growth:build-audience --hours-per-week 4 --horizon 12w` |
| `check-claim-sources` | `/emberdoor-growth:check-claim-sources <file or folder> [--sources claims.json]` | `/emberdoor-growth:check-claim-sources dist --sources claims.json` |
| `find-collaborators` | `/emberdoor-growth:find-collaborators [--gap skill\|capacity\|credibility\|access] [--trial]` | `/emberdoor-growth:find-collaborators --gap capacity --trial` |
| `map-competitors` | `/emberdoor-growth:map-competitors [register file]` | `/emberdoor-growth:map-competitors marketing/competitors.json` |
| `plan-launch` | `/emberdoor-growth:plan-launch [--date YYYY-MM-DD] [--channel <name>,<name>]` | `/emberdoor-growth:plan-launch --date 2027-02-10 --channel hackernews,devto` |
| `position-project` | `/emberdoor-growth:position-project [--against <alternative>] [--audience <segment>]` | `/emberdoor-growth:position-project --against "a shell script" --audience "solo maintainers"` |
| `prepare-fundraise` | `/emberdoor-growth:prepare-fundraise [--type grant\|angel\|vc\|sponsorship\|bootstrap]` | `/emberdoor-growth:prepare-fundraise --type grant` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-personal-brand` | Use before a job search, a funding round, a CFP submission or a collaboration approach, when what a stranger finds no longer matches what you can do, or when your best work is invisible. Produces docs/growth/personal-brand.md. | requirement.v1 -> review.v1 + docs/growth/personal-brand.md |
| `build-audience` | Use when a project has shipped and nobody knows it exists, when publishing started and then stopped, when someone asks what to write about, or when nobody can say which number would prove the publishing is working. Produces docs/growth/audience-plan.md and plan.v1. | adr.v1 (positioning) -> plan.v1 + docs/growth/audience-plan.md |
| `check-claim-sources` | Use before a landing page is published, when a page or template was filled with sample figures or testimonials, or when asked whether the site invents numbers or reviews. Not for judging whether a claim is true, legal advice or outbound text as it is written (the guard-claims hook). | built page or sources + claims.json -> unsourced claims with their place + empty slots for the owner |
| `find-collaborators` | Use when a project has outgrown one person, when a needed skill is missing, when looking for a co-founder, co-maintainer, co-author or research partner, before sending any outreach, or when a previous collaboration ended badly and the next one must not. Produces docs/growth/collaborators.md. Refuses scraped lists and mass identical messages, and hands contracts, IP assignment and employment classification to emberdoor-legal. | requirement.v1 -> plan.v1 + docs/growth/collaborators.md |
| `map-competitors` | Use when a team asks how it compares, before a comparison page, a deck or a positioning decision. Not for choosing what to claim (position-project), for researching a domain, or for watching the pages already recorded (competitor-watch in position-project). | rubric + cited public evidence -> marketing/competitors.json -> landscape report -> positioning-strategist |
| `plan-launch` | Use when a launch date is being discussed, before anything is announced publicly, after a previous launch landed flat, or when someone asks where to post this. Produces docs/growth/launch-plan.md and plan.v1. Concludes "not ready, postpone" when the gate is red. | adr.v1 (positioning) -> plan.v1 + docs/growth/launch-plan.md |
| `position-project` | Use before a landing page, launch, pitch or README rewrite, when the current description would fit three other projects, or when two people on the team answer "who is this for" differently. Produces docs/growth/positioning.md and an adr.v1. | repository + requirement.v1 -> adr.v1 + docs/growth/positioning.md |
| `prepare-fundraise` | Use before approaching any funder, when a grant call or programme is being considered, when a deck exists but has never been stress-tested, or when someone asks "are we ready to raise". Produces docs/growth/fundraising/. | requirement.v1 -> review.v1 + docs/growth/fundraising/ |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-personal-brand` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write` | `emberdoor-growth:personal-brand-strategist` | no |
| `build-audience` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write`, `mcp:runbook_list`, `mcp:runbook_get` | `emberdoor-growth:audience-builder` | no |
| `check-claim-sources` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `find-collaborators` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-growth:collaborator-scout` | no |
| `map-competitors` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-launch` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-growth:launch-strategist` | no |
| `position-project` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-growth:positioning-strategist` | no |
| `prepare-fundraise` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search` | `emberdoor-growth:fundraising-strategist` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
| Evento | Matcher | Script | Timeout | In caso di errore | Cosa fa |
|---|---|---|---|---|---|
| `PreToolUse` | `Write\|Edit` | `guard-claims.mjs` | 10 s | `block` | Chiede conferma prima di scrivere testo in uscita con un'affermazione senza fonte; nega solo quando non riesce a leggere il proprio input. |
<!-- gen:hooks:end -->

In italiano chiede conferma solo per un superlativo accanto a una parola di prodotto o al mercato: "i migliori strumenti per il tuo team" passa in silenzio.

## Il gate sulle affermazioni

`hooks/guard-claims.mjs` (id del gate `growth-claim-substantiation`) viene eseguito su `PreToolUse` per `Write` e
`Edit`. Un riscontro sul *contenuto* del testo è sempre un `ask`, mai un blocco: una percentuale, un
multiplo, una cifra in denaro o un numero di utenti senza fonte accanto; un superlativo non
qualificato; credibilità presa in prestito (`trusted by`, `as seen in`, un blocco di testimonianze);
urgenza fabbricata; o una previsione scritta con la grammatica di un fatto. Il prompt cita i
frammenti esatti e dice cosa li renderebbe pubblicabili.

**Affermazioni ambientali.** Il gate chiede conferma anche per parole come "carbon neutral", "a impatto zero", "ecologico" o "sostenibile". La
frase passa solo quando il testo nomina un inventario delle emissioni del progetto che non è parziale, per esempio
`sustainability/inventory-2026.json` (lo calcola [`emberdoor-sustainability`](/it/plugins/sustainability/)). Un link accanto non
basta, e "non solo a impatto zero" è un'affermazione, non una smentita. Le parole sono in `data/environmental-claims.json`, con le fonti e il
giorno in cui sono state lette; "verde" da solo è escluso, perché quasi sempre è un colore; quelle italiane le abbiamo
aggiunte noi. Passare il gate non significa che la frase sia permessa.

**Blocca in un solo caso**: quando non riesce a leggere il proprio input (stdin vuoto o non
interpretabile, un payload senza `tool_name`, `tool_input` o `file_path`, o una scrittura il cui nuovo
testo manca) oppure quando va in errore. Esce allora con `2` e il motivo su stderr, così un harness
che invia un payload inatteso non passa senza controllo.

**Ambito.** Solo file di prosa (`.md`, `.mdx`, `.markdown`, `.txt`, `.html`, `.htm`, `.rst`, `.adoc`,
`.tex`) in uscita, cioè uno tra:

- un segmento di percorso nella costante `OUTBOUND_DIR`: `growth`, `marketing`, `launch`, `pitch`, `press`,
  `deck`, `decks`, `campaign`, `campaigns`, `outreach`, `landing`, `fundraising`, `brand`;
- un nome di file che corrisponde a `OUTBOUND_FILE`: `landing-page`, `launch-post`, `press-release`,
  `pitch`, `one-pager`, `announcement`, `testimonial`, `prospectus`, `sales-copy`, `ad-copy`,
  `positioning`, `personal-brand`, `investor-update`.

`EXCLUDED_PATH` esclude `node_modules`, `.git`, `.emberdoor`, `plugins`, `scripts`, `site`, `dist`, `build`,
`coverage`, `vendor`, `test`, `tests`, `__tests__`, `spec`, `fixtures`, `snapshots` e `examples`. README,
documentazione, CONTRIBUTING e ADR non corrispondono mai.

**Per spegnerlo** (basta uno di questi):

- `enforcement: "off"` in `.emberdoor/config.json`;
- `{"growth": {"claimGuard": false}}` in `.emberdoor/config.json`;
- un override a tempo in `.emberdoor/overrides.json`. Una voce senza `expires` viene ignorata.

```json
{"overrides":[{"gate":"growth-claim-substantiation","reason":"citato come controesempio","expires":"2026-12-31"}]}
```

Il gate tace finché `emberdoor init` non ha creato `.emberdoor/`.

**Cosa non intercetta.** È un filtro lessicale su cinque pattern di superficie, non un
fact-checker: non distingue un "40% più veloce" vero da uno falso, solo che accanto non c'è la fonte
del numero. Non controlla l'aritmetica (è `emberdoor-economics`), non dà pareri legali (è
`emberdoor-legal`), non può verificare il consenso di un elenco di contatti e non distingue
un'affermazione dalla sua citazione. Un'esecuzione silenziosa significa "niente di evidente", mai
"documentato".

`check-claims.mjs`: quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1.

## Limiti

- `emberdoor doctor` controlla il tipo di `growth.claimGuard` (dichiarata in `data/config-keys.json`) solo finché
  `emberdoor-growth` è abilitato. Con il plugin disabilitato segnala `growth` come impostazione sconosciuta, perché nessuno la legge.
- I risultati di ricerca sono personalizzati e variabili nel tempo. Un conteggio di affollamento
  registrato è un'osservazione datata, non una misura che una seconda esecuzione riproduce.
- Stimare quanto in fretta un concorrente potrebbe copiare una funzionalità è lavoro dentro il
  codice di qualcun altro. Questi agenti obbligano a dichiarare l'assunzione, il che la rende
  onesta senza renderla accurata.
- Il gate è lessicale. Segnalerà un documento di posizionamento che cita «trusted by 10.000
  sviluppatori» come esempio di ciò che non va scritto. È il compromesso corretto per un matcher
  senza parser: approva e prosegui.
- Niente di tutto questo rende un progetto degno di attenzione. Se il collo di bottiglia non è il
  pubblico, l'`audience-builder` ha istruzione di dirlo e fermarsi.
