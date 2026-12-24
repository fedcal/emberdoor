---
title: Contribuire
description: L'asticella di qualità per un asset Emberdoor e i quattro controlli da eseguire in locale prima di aprire una pull request.
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

I contributi sono benvenuti. Due documenti li governano:

- [`AUTHORING.md`](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) — **normativo**, e
  fatto rispettare dalla CI. Leggilo per primo. Una lettura discorsiva è in
  [Scrivere asset](/it/reference/authoring/).
- [`CONTRIBUTING.md`](https://github.com/fedcal/emberdoor/blob/main/CONTRIBUTING.md) — il processo:
  branch, commit, pull request, revisione.

Chi ha contribuito, e come viene riconosciuto un contributo, è in [Collaboratori](/it/project/contributors/).

## I quattro controlli in locale

Eseguili tutti e quattro prima di aprire una pull request. Sono gli stessi controlli che esegue la CI. La CI esegue i test unitari su ogni linea LTS di Node supportata (elencate in `scripts/data/node-lts.json`) su Linux, macOS e Windows. La linea più vecchia è il minimo, quindi usa la 22 o successiva.

```bash
node scripts/validate-assets.mjs                    # ogni asset rispetto ad AUTHORING.md
node scripts/rename/rename.mjs --check          # nessun nome precedente rimasto
node --test 'plugins/*/test/*.test.mjs'  # test unitari, tutti i plugin
cd site && npm ci && npm run build                  # il sito di documentazione
```

| Controllo | Che cosa intercetta |
|---|---|
| `validate-assets.mjs` | Una voce di marketplace senza directory di plugin, un `plugin.json` il cui nome non corrisponde alla directory, frontmatter di agente o skill mancante, un `model` o un `effort` fuori dall'enum ammesso, un corpo di `SKILL.md` oltre le 500 righe, e testo italiano finito dentro un asset. |
| `rename.mjs --check` | Un nome precedente del prodotto in un file tracciato, fuori dalla storia e dal codice di compatibilità. |
| `node --test` | Regressioni nel kernel: risoluzione dei percorsi, archivio di memoria, generatore dell'indice, validatore JSON Schema, contabilità dei token. |
| `npm run build` | Frontmatter non valido e qualunque pagina che non compili. Non controlla i link. |
| `npm run gen:check` (in `site/`) | Una pagina generata (changelog, profili, risoluzione errori) diversa da ciò che produce il suo generatore. Correggi con `npm run gen`. |
| `npm run check:links` (in `site/`, dopo la build) | Link e ancore interni rotti nel sito costruito; exit 1 in caso di errore. |

Solo la build del sito richiede `npm`. Gli altri tre usano la libreria standard di Node.js, perché Emberdoor
stesso ha zero dipendenze a runtime e la sua toolchain si tiene alla stessa regola.

## Che cosa fa GitHub con la tua pull request

- Se non sei maintainer del repository, i workflow sulla tua pull request non partono finché un
  maintainer non li approva. Prima di allora non vedrai esiti dei controlli.
- `main` accetta modifiche solo tramite una pull request con i controlli verdi, compresi i test
  unitari su ogni sistema operativo e linea di Node. Un job macOS può finire come `cancelled` quando
  GitHub non ha un runner libero. Lo riesegue un maintainer: non serve un nuovo push.
- In un workflow possono girare solo le action di proprietà di GitHub, ciascuna fissata all'intero
  SHA del commit, con la versione in un commento a fine riga. Una action di terze parti viene rifiutata.
- GitHub cancella il branch di questo repository quando la pull request viene unita. Un branch nel
  tuo fork lo cancelli tu.

## L'asticella di qualità

Un asset viene rilasciato solo se valgono tutte queste condizioni. È la checklist con cui lavorano i
revisori.

- [ ] Nomina artefatti **concreti**: percorsi di file reali, comandi reali, chiavi di configurazione
      reali.
- [ ] Dichiara **quando non usarlo** e che cosa deliberatamente non copre.
- [ ] Definisce criteri di uscita **misurabili** — soglie, conteggi, gate — non "fallo bene".
- [ ] Dichiara `model:` ed `effort:` e rispetta la tabella di instradamento.
- [ ] Dichiara i contratti di input e output (agenti), o la divulgazione progressiva (skill).
- [ ] Degrada con grazia quando una capacità facoltativa — un server MCP, una CLI
      come `gh` — è assente: rileva, dichiara, prosegui.
- [ ] Il corpo è di 500 righe o meno; il materiale più lungo vive in `references/`.
- [ ] Cita lo standard che applica quando ne esiste uno: un numero di SC WCAG 2.2, un id di
      controllo OWASP ASVS, una clausola ISO, un articolo del GDPR, un numero di RFC.

La regola che coglie in fallo la maggior parte dei primi contributi è **niente riempitivo
generico**. Un asset che si applicherebbe invariato a qualunque progetto è un difetto, non un punto
di partenza.

## Regole non negoziabili

| Regola | Conseguenza se violata |
|---|---|
| Solo inglese dentro i plugin | `validate-assets.mjs` avvisa sui marcatori italiani (exit 0); fallisce solo con `--strict`, che la CI non passa |
| Nessun contenuto di terze parti incorporato | PR respinta; tutto qui è lavoro originale Apache-2.0 |
| Non richiedere, invocare né rilevare un altro plugin | PR respinta. Emberdoor è autosufficiente; il validatore fallisce su un asset che ne nomina uno |
| Zero dipendenze a runtime | PR respinta; solo libreria standard |
| Hook multipiattaforma, solo forma exec | PR respinta; niente pipeline di shell |
| Non modificare mai uno schema `*.v1` in modo rompente | Aggiungi `*.v2` |

## Dove va che cosa

| Contributo | Posizione |
|---|---|
| Un nuovo agente | `plugins/emberdoor-<verticale>/agents/<dominio>-<ruolo>.md` |
| Una nuova skill | `plugins/emberdoor-<verticale>/skills/<verbo>-<oggetto>/SKILL.md` |
| Materiale di riferimento per una skill | `references/` accanto al `SKILL.md`, caricato su richiesta |
| Un nuovo contratto | `plugins/emberdoor-core/schemas/<sostantivo>.v<major>.schema.json` |
| Una nuova giurisdizione | `plugins/emberdoor-legal/packs/<id>.json` — vedi il formato in [emberdoor-legal](/it/plugins/legal/) |
| Documentazione | `site/src/content/docs/{en,it}/…`, entrambe le lingue |

La documentazione è bilingue EN/IT e vive in `site/`, mai dentro un plugin. Le pagine italiane
mantengono nomi di file e `sidebar.order` identici; viene tradotto solo il contenuto.

## Template di issue

Il repository include sette file sotto `.github/ISSUE_TEMPLATE/`: `bug.yml`, `asset.yml` (proposta di asset), `jurisdiction.yml` (proposta di pack di giurisdizione), `docs-wrong.yml` e `docs-missing.yml` (documentazione), `tester-feedback.yml` (riscontro di chi prova Emberdoor) e `config.yml`, che instrada tutto il resto.

Usa il template delle giurisdizioni per un pacchetto di conformità: chiede, controllo per controllo,
se la citazione è stata confermata su un testo ufficiale — la domanda che decide se
`unverifiedCitation` resta `true`.

Codici di uscita attesi dei quattro controlli locali: `node scripts/validate-assets.mjs` esce con `0` se pulito (gli avvisi, compresi i marcatori italiani, escono comunque con `0`; solo `--strict` fallisce) e con un codice diverso da zero su un errore; `rename.mjs --check` esce con `0` se pulito e con `1` se è rimasto un nome precedente; `node --test` esce con `0` se ogni test passa e con `1` altrimenti; `npm run build` esce con `0` e stampa `Complete`. `npm run gen:check` e `npm run check:links` escono con `1` su una deriva o un link rotto.

## Licenza

Apache-2.0. Contribuendo accetti che il tuo contributo sia rilasciato sotto tale licenza. Vedi
[`LICENSE`](https://github.com/fedcal/emberdoor/blob/main/LICENSE) e
[`NOTICE`](https://github.com/fedcal/emberdoor/blob/main/NOTICE).
