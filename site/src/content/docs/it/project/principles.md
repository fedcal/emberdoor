---
title: Principi
description: "I principi che Emberdoor applica a sé stesso, ciascuno con il controllo, gate o job di CI che oggi lo fa rispettare, o con la nota che nessuno lo fa."
sidebar:
  order: 4
last_reviewed: "2026-12-08"
---

Emberdoor applica a sé stesso la propria regola: un principio conta come rispettato solo quando qualcosa che non è la memoria del maintainer lo fa rispettare. Questa pagina elenca ogni principio con quel qualcosa, indicato per nome. Dove nulla lo fa rispettare, la tabella lo dice.

I principi vengono dalle sezioni 1 e 2 di [`ROADMAP.md`](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md) e dalla sezione 0 di [`AUTHORING.md`](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md), il contratto di scrittura normativo. Ogni pull request deve superare `node scripts/validate-assets.mjs`, i test unitari e la build del sito. I workflow `Validate` e `Documentation` li eseguono.

## I pilastri

| Principio | Meccanismo che lo fa rispettare oggi |
|---|---|
| **Evidenza prima delle affermazioni.** Nessun «fatto» senza un'esecuzione superata; nessuna cifra senza un comando. | Per gli utenti, il gate `verify-before-claiming` nega un breve elenco di frasi in inglese quando nel turno non è riuscito alcun controllo che conosce, e registra in una ricevuta ogni altra dichiarazione. Per questo repository, il controllo dei conteggi in `scripts/validate-assets.mjs` confronta con l'albero ogni cifra di plugin, agenti, skill e schemi e ogni versione di rilascio in prosa, e fallisce se divergono. Prezzi, citazioni legali e SHA delle action non sono fatti rispettare da un meccanismo; li controlla un revisore. |
| **Meccanismi prima dei prompt.** Una regola è un hook o uno schema, non una frase in un prompt. | I ventidue gate elencati in [Gate](/it/reference/gates/). Ognuno ha una pagina che dice che cosa non intercetta. |
| **Contratti versionati.** Gli agenti si passano artefatti che validano contro uno schema versionato, e uno schema pubblicato non si modifica mai; si aggiunge `vN+1`. | `blackboard_write` valida contro lo schema prima di scrivere ([Contratti](/it/concepts/contracts/)). La regola di non modificare mai uno schema pubblicato non è fatta rispettare da un meccanismo; `CODEOWNERS` instrada le modifiche agli schemi verso la revisione e, con un solo maintainer, quell'instradamento non aggiunge un secondo revisore. |
| **Zero dipendenze a runtime nel kernel.** Solo la libreria standard di Node. | Nessun plugin ha un `package.json` e il job dei test unitari gira senza un passo di installazione per i plugin, quindi un import di terze parti fa fallire l'esecuzione. Nessun controllo elenca gli import. |
| **Possedere le discipline di ingegneria e farle rispettare con meccanismi** (decisione D28). | In parte. `validate-assets.mjs` fallisce su un asset che nomina il plugin a cui Emberdoor delegava prima, o che cita un `emberdoor-<plugin>:<id>` inesistente (M92, pubblicato nella 0.3.1). La pipeline delle discipline vera e propria (M93) non è costruita. |

## Come si ordina il lavoro

| Principio | Meccanismo che lo fa rispettare oggi |
|---|---|
| **Prima il controllo, poi contratto o gate, poi l'agente.** Un nuovo dominio entra come controllo deterministico. La ragione è l'[audit della flotta di agenti](/it/project/story/). | Non fatto rispettare da un meccanismo. Un revisore rifiuta un agente aggiunto senza un controllo che lo mantenga vero. |
| **L'avanzamento è copertura di compiti reali, non numero di asset.** | `scripts/task-coverage.mjs` gira in CI e termina con 1 quando una voce del catalogo dei compiti punta a un asset o a un test che non esiste più, e con 2 quando non si è potuto misurare nulla. |
| **«Non ho potuto misurare» non è mai un successo.** Gli script di controllo terminano con 0 se puliti, 1 se ci sono violazioni, 2 se non possono misurare. | Gli script citati sopra lo rispettano e `validate-assets.mjs` fa fallire un risultato `unmeasured`. Che ogni nuovo script lo rispetti non è fatto rispettare da un meccanismo. |
| **Validare prima di allargare** (D24, mantenuta da D26). | Non fatto rispettare da un meccanismo. Il trigger di ripianificazione T13 in `ROADMAP.md` dice che cosa riapre la decisione. |
| **In incubazione e stabile.** Un plugin dichiara quale dei due è, e uno in incubazione è spento di default. | Il controllo dei marcatori di stato in `validate-assets.mjs` confronta ogni manifesto con la voce del marketplace. |

## Come si mantiene onesto il repository

| Principio | Meccanismo che lo fa rispettare oggi |
|---|---|
| **Gli asset sono in inglese; solo la documentazione è bilingue.** | `validate-assets.mjs` cerca negli asset marcatori di italiano e stampa un avviso. Un avviso non fa fallire l'esecuzione. |
| **Gli hook funzionano su Linux, macOS e Windows.** | `validate-assets.mjs` rifiuta un hook di tipo comando che non sia in forma exec, e i test unitari girano su tutti e tre i sistemi nel workflow `Validate`. |
| **Gli hook non cambiano in silenzio.** | Il controllo di integrità degli hook (M07) in `validate-assets.mjs` confronta ogni hook con un manifesto committato. |
| **Il riferimento è generato, mai modificato a mano.** | `npm run gen:check` nel workflow `Documentation` fallisce quando una pagina generata differisce dall'output del suo generatore. |
| **Ogni link si risolve.** | `npm run check:links` fallisce su un link interno o un frammento rotto. |
| **Ogni pagina ha una data di revisione.** | Il controllo delle date di revisione in `validate-assets.mjs`. |
| **Le action sono fissate per SHA del commit.** | Non fatto rispettare da un meccanismo. I workflow lo rispettano e un revisore controlla. |
| **Le due lingue cambiano nella stessa pull request.** | Non fatto rispettare da un meccanismo. |
| **La roadmap non cancella né rinumera mai.** Gli id delle milestone non si riusano. | Non fatto rispettare da un meccanismo. `scripts/github-roadmap-sync.mjs` termina con 1 su una divergenza che non sovrascrive, e questo copre solo il lato GitHub. |

## Che cosa questa tabella non può dirti

Un meccanismo che esiste mostra che la regola è controllata, non che la regola sia giusta. La valutazione dei risultati (M84) non è stata eseguita, quindi nessun principio qui è stato dimostrato capace di rendere più forti i progetti.
