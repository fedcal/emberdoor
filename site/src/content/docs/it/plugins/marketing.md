---
title: emberdoor-marketing
description: "Controlli su ciò che esce da un progetto per essere guardato: il pacchetto di un post, una serie di immagini, un video finito. Non pubblica e non genera nulla."
sidebar:
  order: 14
last_reviewed: "2026-12-31"
---

`emberdoor-marketing` è **in incubazione** e spento di default. Controlla i file che escono da un
progetto per essere guardati. Non pubblica, non programma e non invia nulla, e non contiene alcun
generatore di immagini, video o voce.

Ogni controllo finisce allo stesso modo: **0** i controlli eseguiti sono passati, **1** ci sono
difetti, **2** qualcosa non si è potuto misurare. Quando ci sono entrambi, l'esito è **1** e vengono stampati
entrambi gli elenchi, anche negli [altri controlli](#altri-controlli). Ogni esecuzione stampa che cosa non copre. Un
esito pulito non significa che un contenuto sia lecito, vero o buono. Questa non è una consulenza
legale o professionale. I messaggi dei controlli sono in inglese.

Un'impostazione di tipo sbagliato, un'opzione sconosciuta, un file che non si capisce o un elemento SVG che il
controllo non legge danno esito 2.

## Un post che una persona può pubblicare

Skill `prepare-post`. Un post è una cartella con `post.json`, un testo per canale, i file
multimediali e le righe che dicono che puoi usarli.

```bash
node <plugin>/scripts/check-post.mjs cartella-del-post
```

Controlla la lunghezza per canale contro una riga datata, tipo, peso, misure e durata di ogni file,
il testo alternativo, una fonte per ogni numero, voto o citazione attribuita, i segnaposto rimasti
nel testo, chi paga, come è stato fatto ogni file, la riga dei diritti e un'approvazione legata al
contenuto esatto. Quando tutto passa scrive `publish/<canale>.txt`, pronto da incollare.

I limiti dei canali stanno in `data/channels.json`, ciascuno con la pagina in cui è stato letto e il
giorno. Una riga più vecchia di 90 giorni dà 2 e stampa la pagina da rileggere. Ci sono righe per
LinkedIn, X, Mastodon e, solo per il titolo, TikTok. Gli altri canali danno 2.

## Una serie di immagini

Skill `design-image-set`. Un SVG per formato, poi:

```bash
node <plugin>/scripts/check-image-set.mjs cartella
```

Legge il sorgente, non i pixel: misure, dimensione del testo su un telefono, contrasto su un fondo
pieno dichiarato, zona sicura, diritti di immagini e font incorporati, numeri con una fonte, e se
ogni esportazione viene dal sorgente attuale. Non può dire se il testo sta nel suo riquadro.

## Un video finito

Skill `prepare-video`, per un video fatto con qualunque strumento.

```bash
node <plugin>/scripts/check-subtitles.mjs intervento.srt --script copione.txt
node <plugin>/scripts/check-video.mjs cartella-del-video
```

Controlla durata, misure e proporzione dall'indice MP4 o MOV, i sottotitoli (presenti, sovrapposti,
troppo veloci, troppo lunghi, numeri diversi dal copione approvato), diritti e consenso per ogni
scena, dichiarazioni, e il volume se imposti un obiettivo e hai già `ffmpeg`. I limiti dei
sottotitoli hanno un valore iniziale solo per l'inglese: per l'italiano imposta i tuoi, altrimenti
l'esito è 2.

Un video fatto da un modello deve dirlo nella prima scena e nella descrizione. Il controllo conosce un elenco fisso di
formule in inglese e in italiano, come «Made with AI» o «Realizzato con l'IA», e nessuna impostazione lo estende. Le altre
lingue non vengono lette. È un elenco di parole, non una lettura della frase: una negazione insolita può ancora passare.

## I diritti di ogni elemento

Il registro `asset-rights` ha una riga per ogni immagine, font, brano o clip: da dove viene, la
licenza e il giorno in cui l'hai letta, l'uso commerciale, i canali consentiti, la scadenza. Le
stesse righe servono a un gioco o a un documento.

## Che cosa non fa

Non usa la rete. Non verifica che una dichiarazione in un file sia vera, che un consenso esista o che
un nome sia davvero chi ha approvato. Misure e limiti di Instagram, YouTube, Threads, Bluesky e
Pinterest non sono ancora registrati.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-marketing@emberdoor
/plugin enable emberdoor-marketing@emberdoor
```
<!-- gen:enable:end -->

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `communications-lead` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `content-editor` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `marketing-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `media-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `search-analyst` | `haiku` | `low` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `social-manager` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `tracking-architect` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `communications-lead` | Use when an announcement pack or a holding statement must be prepared, each factual sentence with its source, an approver and any embargo date recorded. Do not use for changelogs, upgrade guides or advisories (release-communicator), a launch plan (launch-strategist), a single post (content-editor) or an incident review (postmortem). | `plan.v1` → `.emberdoor/blackboard/<wave>/communications-lead.json` |
| `content-editor` | Use when outbound copy (a post, a short release announcement) must be drafted or revised from a brief with sourced claims and checked against channel limits. Do not use to set positioning (positioning-strategist), time a launch, fill a calendar or draft replies (social-manager), prepare an announcement pack, embargoed or holding statement (communications-lead), or publish anything. | `handoff.v2` → `.emberdoor/blackboard/<wave>/content-editor.json` |
| `marketing-planner` | Use when a period marketing plan must be built or revised from positioning, segments and a budget split across channels, with a registered metric and a baseline per objective. Do not use for one person's publishing cadence (audience-builder), one launch (launch-strategist) or a delivery roadmap (roadmap-planner). | `plan.v1` → `.emberdoor/blackboard/<wave>/marketing-planner.json` |
| `media-analyst` | Use when an advertising spend or performance export has arrived, or a media plan is drafted, to compare it with the plan and propose a reallocation with its arithmetic. Do not use for cloud or model costs (finops-analyst, ai-cost-controller) or the period marketing plan (marketing-planner). | `review.v1` → `.emberdoor/blackboard/<wave>/media-analyst.json` |
| `search-analyst` | Use when the built-site check or a saved search export has many findings to sort, grouping them by page template and ranking by affected URLs. Do not use to plan what to publish (audience-builder), to fix page speed (frontend-performance-engineer) or to write pages (technical-writer). | `review.v1` → `.emberdoor/blackboard/<wave>/search-analyst.json` |
| `social-manager` | Use when a social content calendar must be filled or checked, public replies drafted from a mentions or comments export, or a listening digest and partnership rows read. Do not use to write one announcement or post package (content-editor), a press or holding statement (communications-lead) or release notes (release-communicator). | `plan.v1` → `.emberdoor/blackboard/<wave>/social-manager.json` |
| `tracking-architect` | Use when a tool that holds customer data is added, or a conversion is defined or redefined, to settle the system of record per customer field and each conversion across tools. Do not use to design a database schema (database-architect) or to review how code handles personal data (privacy-engineer). | `review.v1` → `.emberdoor/blackboard/<wave>/tracking-architect.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `design-image-set` | `/emberdoor-marketing:design-image-set [image set folder]` | `/emberdoor-marketing:design-image-set social/release-card` |
| `prepare-post` | `/emberdoor-marketing:prepare-post [package folder]` | `/emberdoor-marketing:prepare-post social/post-2027-01-12` |
| `prepare-video` | `/emberdoor-marketing:prepare-video [video folder or subtitle file]` | `/emberdoor-marketing:prepare-video social/demo-video` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `design-image-set` | Use when images leave the project to be looked at. It calls no image generator. Not for interface design (emberdoor-dev), a logo or brand direction, video, or print colour. | message and formats -> SVG sources, exports, measurements |
| `prepare-post` | Use for a release announcement, a LinkedIn, X or Mastodon post, or a post with a video or images, and before publishing text someone else drafted. It publishes, sends and schedules nothing. Not for launch timing (emberdoor-growth plan-launch), a publishing cadence (build-audience) or making images and video. | brief and sources -> post package, checked |
| `prepare-video` | Use for a demo, a release or vertical video, or to check SRT and VTT files. It renders, generates and publishes nothing. Not for a post's text (prepare-post) or images (design-image-set). | brief and finished file -> script, storyboard, subtitles, delivery checks |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `design-image-set` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-post` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-video` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
| Evento | Matcher | Script | Timeout | In caso di errore | Cosa fa |
|---|---|---|---|---|---|
| `PreToolUse` | `Write\|Edit` | `guard-copy.mjs` | 10 s | `block` | Dove un progetto dichiara le cartelle dei testi, chiede conferma prima di scrivere un testo con un'affermazione senza riga che la sostenga, una frase vietata o un confronto con un concorrente; nega solo quando non riesce a leggere il proprio input. |
| `PreToolUse` | `mcp__.*` | `guard-outbound.mjs` | 10 s | `block` | Dove un progetto dichiara quali invii richiedono approvazione, nega un messaggio che nessuna persona ha approvato, già consegnato o con una frase vietata. |
<!-- gen:hooks:end -->

## Controllo dei testi e approvazione dei messaggi

Entrambi restano spenti finché il progetto non dice che cosa sorvegliare, nel blocco `marketing` di
`.emberdoor/config.json`.

**Controllo dei testi.** Con `paths.copy` (un elenco di cartelle), scrivere lì un testo chiede conferma quando contiene
un numero, un primato o una citazione senza una riga in `marketing/claims.json` (le parole, una fonte e il giorno in cui è
stata letta), una frase vietata dal profilo di voce, un confronto che nomina un concorrente del registro o una riga del
registro scaduta. Non rifiuta mai una scrittura per ciò che il testo dice. Un confronto viene anche lasciato come segnale
per `emberdoor-legal`. `copyGuard: false` lo spegne. Legge le parole, non il significato: il silenzio non dice che
un'affermazione sia vera. Chiede anche per cifre semplici: sul corpus scritto a mano del suo test, ha chiesto conferma per
4 testi su 20 che non avevano nulla da chiarire.

**Profilo di voce.** `.emberdoor/voice.json`, con `"format": "voice.v1"`, `traits` (con i campioni da cui vengono),
`banned` (`phrase` o `pattern`) e `action`. Sono applicati soltanto i divieti. `check-copy.mjs` legge tutti i file di
testo, o una sola bozza con `--draft`, e indica riga e divieto; `--links` elenca gli indirizzi citati, da leggere uno per
volta.

**Approvazione dei messaggi.** `outbound.requireApproval` indica, per ogni tipo di canale, gli strumenti che inviano:
`{ "chat": ["mcp__slack__slack_send_message"] }`. Un invio di questo tipo viene rifiutato finché una persona non ha
approvato quel testo esatto da un terminale con `approve-message.mjs <bozza> --channel chat --to <dest> --by <chi> --prepared-by <chi>`.
L'approvazione lega il testo e i destinatari (`--to`); una chiamata che porta altro, come blocchi o allegati, viene
rifiutata. L'invio di uno strumento non elencato resta al gate dei connettori, che chiede conferma. Un'approvazione vale una consegna, con la sua ricevuta; un testo cambiato ne richiede una nuova; alla scala `enterprise`
chi prepara non approva. Un profilo con `"action": "block"` rifiuta anche una frase vietata. L'approvazione viene impegnata
prima della chiamata, quindi un invio fallito ne richiede un'altra. Il registro è un file del progetto: questo ferma un
invio fatto per errore, non chi modifica il registro.

## Altri controlli

Ogni script sta nella cartella `scripts/` del plugin, si esegue con `node`, non scrive alcun file e risponde 0, 1 o 2. L’intestazione dice quali file e colonne legge. Quando uno di questi trova difetti e anche qualcosa che non può misurare,
risponde 1 e stampa entrambi.

| Script | Che cosa controlla |
|---|---|
| `check-campaign-links.mjs --links <file>` | i tag di campagna, il minuscolo, il medium ammesso, nessun dato personale |
| `check-segments.mjs` | segmenti con evidenza graduata; una base di consenso per quelli contattati nell’UE |
| `check-calendar.mjs` | il calendario editoriale: righe complete, niente scaduto o sovrapposto, indicazione di sponsorizzazione, lunghezza |
| `check-assets.mjs` | ogni risorsa usata ha un diritto non scaduto per quel canale |
| `check-plan.mjs` | il piano di marketing: valore di partenza, metrica nota, budget che torna |
| `check-brand-kit.mjs` | i file del brand kit esistono e hanno i diritti; nessun secondo file di palette (cercato per nome di file: file di palette, colori o token, quindi una palette tenuta in `theme.css` o in una configurazione di Tailwind non viene vista); ogni variante del logo è indicata nel kit |
| `dark-pattern-check.mjs` | nei percorsi dichiarati uscire non richiede più passi che entrare, nessun consenso è già spuntato e nessuna frase fa vergognare chi rifiuta; non trae conclusioni legali |
| `competitor-lint.mjs` | ogni affermazione su un concorrente ha data, fonte, grado di prova e non è scaduta, e i punteggi seguono regole fissate prima |
| `check-replies.mjs` | le bozze di risposta pubblica citano una fonte per prezzi, rimborsi e date |
| `listen.mjs --export <csv>` | che cosa si dice, come conteggi per tema |
| `check-partners.mjs` | le righe sponsorizzate rimandano a un partner e a una regola di trasparenza datata |
| `check-conversions.mjs <report>` | le conversioni sono definite; i ritorni dichiarano modello e finestra |
| `check-data-map.mjs --catalogue <json>` | per ogni campo cliente: sistema di riferimento e modo di cancellarlo |
| `check-lifecycle.mjs` | i messaggi automatici hanno un responsabile, un modo di fermarli e una base |
| `check-contacts.mjs <csv>` | ogni contatto ha una fonte, una data e una base |
| `check-paid-search.mjs --export <csv> --site <dir>` | gli annunci puntano a pagine esistenti, con tag e a piano |
| `campaign-report.mjs --export <csv>` | efficienza della spesa con il modello di attribuzione accanto |
| `tracking-check.mjs --source <dir>` | le chiamate di analisi rispetto al piano di tracciamento |
| `check-site.mjs <dir>` | titoli, descrizioni, canonical, robots, sitemap, pagine orfane, profondità, JSON-LD |

## Che cosa il reparto non fa mai

Non pubblica, non invia e non spende, e non dice mai che un’affermazione, un’indicazione di sponsorizzazione o una base di consenso è lecita.
Sono istruzioni e limiti degli script, non un blocco: una persona controlla comunque il risultato.
