---
title: Processo di release
description: "Come una release arriva agli utenti: bump in lockstep, gate, tag di release e per plugin, release GitHub, installazione di prova, directory Anthropic."
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Questa pagina è per i maintainer. La procedura passo per passo e normativa è il runbook
`publish-release` (`.foundry/runbooks/publish-release.md`); questa pagina ne spiega la forma e il
motivo di ogni passo. Per ciò che fa un utente con una release, vedi
[Aggiornare Emberdoor](/it/start/updating/).

## Che cosa significa «pubblicato» qui

`fedcal/emberdoor` è esso stesso il marketplace: `.claude-plugin/marketplace.json` elenca 30
plugin sotto `plugins/`, tutti alla stessa versione. Gli utenti leggono `marketplace.json` dal
branch predefinito, quindi **spingerlo su `main` lo pubblica**; non esiste un caricamento separato.
Due altre cose rendono una release utilizzabile e verificabile, ed entrambe sono ora automatizzate:

- Il `claude plugin update` di un utente installa una nuova copia solo se è cambiata la `version` nel
  `plugin.json`, quindi ogni release aggiorna tutti i 35 plugin.
- Un intervallo di dipendenza come `emberdoor-core ^0.3.0` si risolve sui tag git chiamati
  `<nome-plugin>--v<versione>` in questo repository, quindi ogni release porta anche un tag per ciascuno dei 35 plugin.

Fonti: [publish](https://code.claude.com/docs/en/plugins/publish) e
[plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies), consultate il 2026-12-07.

## Come si numerano le versioni

La numerazione riparte dopo la patch 10: `0.2.9`, `0.2.10`, `0.3.0`, `0.3.1` … `0.3.10`, `0.4.0` …,
quindi un minore contiene al massimo undici rilasci e non esiste una `0.2.11`. Un numero di versione
non indica una fase della roadmap: le fasi hanno un nome nella roadmap. Poiché il caret su `0.x` fissa
il minore, **ogni release che apre un nuovo minore riscrive nello stesso commit tutti gli
intervalli `emberdoor-core`** (`^0.3.0` ora, `^0.4.0` al minore successivo), e gli utenti aggiornano
insieme kernel e verticali (`ADR-0007`, `docs/adr/`). Calcola il numero da questa regola prima del
commit di aumento.

## Il flusso

1. **Aumento in lockstep** su un branch `release/X.Y.Z`: `version` in ogni
   `plugins/*/.claude-plugin/plugin.json`, `metadata.version` nel marketplace e il taglio del
   changelog (`## [Unreleased]` diventa `## [X.Y.Z] — DATA` in `CHANGELOG.md`; poi esegui `npm run gen` in `site/` e committa, perché le due pagine changelog del sito sono generate da quel file e altrimenti `npm run gen:check` fallisce).
2. **Controlli**, in locale e in CI: `validate-assets`, i test unitari, la build del sito e
   `node scripts/release-tags.mjs --check`. L'ultimo fallisce, indicando il file, quando un
   `plugin.json`, la versione del marketplace, il nome di una voce o l'intestazione del changelog non
   concordano. Gira nel workflow `Validate` a ogni pull request, quindi una release aggiornata a metà
   non può arrivare su `main`.
3. **Merge della pull request** con un merge commit (mai squash: il tag deve stare sul commit che la
   CI ha costruito) e attesa che `Validate` passi su `main`.
4. **Tag** di quel commit, annotato, e push del tag:

   ```bash
   git tag -a "vX.Y.Z" -m "Emberdoor vX.Y.Z"
   git push origin "vX.Y.Z"
   ```

5. **Il workflow `Release`** (`.github/workflows/release.yml`) parte da quel push del tag ed esegue
   cinque job. Si può avviare anche a mano, con un input di versione, per rieseguire una parte.

   | Job | Che cosa fa | Fallisce quando |
   |---|---|---|
   | `verify` | Esegue `release-tags.mjs --check --tag vX.Y.Z` sul commit del tag. | Il tag è leggero, malformato o fuori da `main`; manifest, marketplace e changelog non concordano; nessuna esecuzione di `Validate` è riuscita su quel commit. |
   | `plugin-tags` | Crea e spinge i tag annotati `<plugin>--vX.Y.Z`, uno per ciascuno dei 35 plugin, sullo stesso commit (`contents: write`, solo questo job e `release`). | Esiste un tag con quel nome su un commit diverso. |
   | `parts` | Crea l'archivio dei sorgenti e l'elenco delle sue parti, e firma una dichiarazione di dove sono stati costruiti. Non può scrivere nel repository. | Un plugin ha un'altra versione o non ha licenza, oppure porta pacchetti che l'elenco non nominerebbe. |
   | `release` | Crea la release GitHub se non esiste, con quei file e con note tagliate dalla sola sezione `[X.Y.Z]`. Poi aggiunge i risultati dei controlli del commit. | Quella sezione è vuota, oppure c'è solo una parte dei quattro risultati. |
   | `smoke-install` | In una directory di configurazione vuota: aggiunge `fedcal/emberdoor#vX.Y.Z`, installa `emberdoor-core` e `emberdoor-dev` e verifica che `claude plugin list --json` riporti X.Y.Z per entrambi. | Un'installazione fallisce o riporta un'altra versione. |

   Rieseguirlo salta i tag che stanno già sullo stesso commit e lascia stare una release esistente.
   Niente, lì dentro, sposta o cancella un tag.
6. **Leggi l'esecuzione.** Uno `smoke-install` rosso significa che chi installa quel tag ottiene
   qualcosa di diverso dalla release. Non si corregge spostando il tag: si pubblica la patch successiva.

Lo script si può usare da solo:

```bash
node scripts/release-tags.mjs                      # elenca i tag che creerebbe
node scripts/release-tags.mjs --create --dry-run   # che cosa creerebbe, salterebbe o rifiuterebbe
node scripts/release-tags.mjs --create --push      # crea e spinge; salta i tag sullo stesso commit, exit 1 se un tag sta altrove
```

Usa `git` semplice, quindi non serve il binario `claude`. `claude plugin tag --push` eseguito da ogni
directory di plugin crea gli stessi tag; usa lo script perché li fa per tutti i 35 plugin e si rifiuta di spostarne uno.

La tabella dei job qui sopra rispecchia i cinque job di `.github/workflows/release.yml` (`verify`, `plugin-tags`, `parts`, `release`, `smoke-install`). La procedura passo per passo è il runbook `publish-release`: leggilo con il tool `runbook_get` del server MCP `emberdoor`, nome `publish-release`.

## Che cosa contiene una release

La prima release creata da un workflow che ha il job `parts` è la prima a contenere questi file. Le
release precedenti non ne hanno nessuno.

| File | Che cos'è |
|---|---|
| `emberdoor-X.Y.Z.tar.gz` | I sorgenti al tag. |
| `emberdoor-X.Y.Z.cdx.json` | L'elenco delle sue parti, in [CycloneDX 1.5](https://cyclonedx.org/docs/1.5/json/): ogni plugin con la versione, la licenza e i plugin di cui ha bisogno. I plugin non portano pacchetti di terzi, e se uno lo facesse il job si fermerebbe. I pacchetti che costruiscono questo sito e l'app desktop non ci sono. |
| `emberdoor-X.Y.Z.provenance.sigstore.json` | La dichiarazione firmata che il workflow di questo repository ha costruito i due file qui sopra, e da quale commit. |
| `check-result-*.json` | Quattro risultati per il commit del tag: i test, la ricerca di credenziali, la ricerca di debolezze note nelle dipendenze e l'analisi del codice. |

Per verificare che i file vengano da questo repository:

```bash
gh release download vX.Y.Z --repo fedcal/emberdoor --pattern 'emberdoor-*'
gh attestation verify emberdoor-X.Y.Z.tar.gz --repo fedcal/emberdoor
gh attestation verify emberdoor-X.Y.Z.cdx.json --repo fedcal/emberdoor
```

Questo dice dove è stato costruito un file e che da allora non è cambiato. Non dice che il codice sia
senza difetti.

## Che cosa dimostra e che cosa non dimostra l'installazione di prova

È stata eseguita in locale il 2026-12-07, con Claude Code 2.1.332 (la versione fissata allora da
`validate.yml`) e una `CLAUDE_CONFIG_DIR` vuota, senza login: `plugin marketplace add`,
`plugin install` e `plugin list --json` funzionano tutti senza autenticazione. Il job quindi non
richiede alcun segreto. Dimostra che il tag è un marketplace valido, che da esso si installano due
plugin e quale versione riportano. **Non** avvia una sessione, quindi non dimostra che un hook scatti
o che il server MCP risponda; il controllo interattivo resta un passo manuale del runbook.

## Tornare indietro

Non cancellare né spostare mai un tag pubblicato: chi consuma fissa i tag e i digest, e la storia è la
traccia di audit. Una release difettosa si ritira pubblicando la patch successiva e dicendo nella sua
voce di changelog quale versione è ritirata e perché. Chi ha già aggiornato riceve la patch nello
stesso modo in cui ha ricevuto la release.

## Che cosa impone GitHub

Dal 2026-12-24 il repository ha queste protezioni, e ogni release deve rispettarle.

- Una modifica arriva su `main` solo con una pull request i cui controlli sono verdi, compresi i test
  unitari su tutta la matrice. Il ruolo di amministratore del repository può scavalcare la regola solo
  su una pull request, e nessuno può forzare un push su `main` o cancellarlo.
- I tag che corrispondono a `v*`, `*--v*` e `desktop-v*` non si possono spostare né cancellare, senza
  eccezioni. Un tag sul commit sbagliato resta: pubblica la patch successiva.
- Possono girare solo le action di proprietà di GitHub, ciascuna fissata all'intero SHA del commit.
- I workflow di chi contribuisce dall'esterno aspettano l'approvazione di un maintainer.
- GitHub cancella il branch quando la sua pull request viene unita.

## La directory di Anthropic

La directory di Anthropic è un **canale separato** da questo marketplace. È il catalogo che si
sfoglia su claude.ai e in Cowork; un plugin aggiunto da lì arriva in Claude Code tramite la
sincronizzazione dell'account. Che cosa dice la documentazione ufficiale (consultata il 2026-12-07):

- Si invia da [claude.ai/directory/manage](https://claude.ai/directory/manage), e inviare richiede un
  piano claude.ai a pagamento.
- `claude-plugins-official` non accetta invii dal portale, e il README di quel repository dice che le
  pull request non vengono monitorate. Non esiste una strada tramite pull request.
- Il portale applica regole della directory che `claude plugin validate` non controlla, ed esegue
  anche una scansione di sicurezza e una revisione delle policy: una verifica locale pulita non
  garantisce l'accettazione.

**Emberdoor oggi non è elencato nella directory di Anthropic.** Non è stato inviato nulla. Ciò che si sa
sulla possibilità di farlo:

- `claude plugin validate plugins/emberdoor-core --strict` passa su Claude Code 2.1.358 (eseguito il
  2026-12-24), con un solo avviso dei controlli della directory, l'icona mancante, e una nota su `bin/`:
  *«Claude Code loads plugins with files in bin/, but claude.ai refuses them. To publish there, move the
  files elsewhere and run them by path.»* `emberdoor-core` distribuisce lì la sua CLI (`bin/emberdoor.mjs`).
  Claude Code non ne risente; la directory sì. Spostarla è una decisione sul comando `emberdoor` nel `PATH`
  e non è stata presa. Nessun altro plugin ha una directory `bin/`.
- Quali componenti si caricano fuori da Claude Code è una domanda a cui questo progetto **non ha
  risposto**. La [tabella ufficiale del supporto dei componenti](https://claude.com/docs/plugins/platform-support#compare-component-support-by-app)
  li elenca per app; non è stata confrontata con gli hook, il server MCP e i workflow di Emberdoor, che
  portano i gate. Un plugin i cui gate girano solo in Claude Code arriverebbe agli utenti di claude.ai senza di essi.

Finché entrambe le domande restano aperte, questo marketplace è l'unico modo supportato di installare Emberdoor.
