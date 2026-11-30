# Foundry: valutazione architetturale, parte B (punti di forza, debolezze, rischi, igiene open source)

Questa parte è la traduzione in italiano, con espansione e senza sintesi, delle sezioni 3.1, 3.2, 3.3, 3.4, 4.1, 4.2 e 4.3 del rapporto `.foundry/blackboard/project-assessment/solution-architect.md`. Autore del rapporto originale: `foundry-dev:solution-architect`, in sola lettura. Commit valutato: `f195983` su `main`, data 2026-11-29. Gli identificatori tecnici (percorsi, comandi, nomi di check, ID di criterio) restano in inglese.

**Etichette usate in tutto il documento**

- **could-not-measure** (non misurabile) significa che per quella voce non è stato misurato nulla.
- **paraphrased** significa che la formulazione del criterio è parafrasata.
- **Aggiornamento verificato** indica un fatto confermato dalla sessione del maintainer il 2026-11-29/30, aggiunto qui come evidenza confermata con il suo stato attuale. Queste note correggono o integrano il rapporto originale, che fotografa lo stato al commit `f195983`.

**Evidenza confermata dal maintainer (2026-11-29/30), riepilogo**

| Fatto verificato | Gravità | Stato attuale |
|---|---|---|
| Il file committato `.claude/settings.json` conteneva `"defaultMode": "bypassPermissions"` | alta | rimosso nella v0.2.3 |
| La segnalazione privata delle vulnerabilità (GHSA) era disabilitata, mentre `SECURITY.md` indirizza i segnalatori lì | alta | in corso di abilitazione |
| `main` non aveva alcuna protezione di branch | alta | in corso di aggiunta (nessuna review obbligatoria, un solo maintainer) |
| Il server MCP dichiara la versione `0.1.0` (`plugins/foundry-core/mcp/server.mjs:25`) | media | ancora aperto |
| Il requisito minimo di Node nel README era obsoleto | bassa | corretto nella v0.2.2 |
| L'ADR `0004` era citato ma assente | media | ora esiste (v0.2.3) |

---

## 4. Punti di forza

Ogni punto di forza è accompagnato dall'evidenza che lo sostiene: riferimenti `file:riga`, numeri misurati e comandi.

### 4.1 Gate onesti, con la storia dei fallimenti fail-open scritta nel codice

I commenti nel codice registrano modi di fallimento reali, non desideri. Questo è raro: la maggior parte dei progetti documenta come dovrebbe funzionare un gate, non come ha smesso di funzionare.

- `emit` usa `writeSync` perché una pipe asincrona troncava le decisioni (`lib/foundry.mjs:861-871`).
- Stop e SubagentStop usano il canale `decision:block` perché `permissionDecision` veniva ignorato in silenzio (`:893-907`).
- Il firewall è diventato opt-in dopo che si era armato da solo su ogni repository (`subagent-firewall.mjs:16-20`).
- Il bug `prompt` contro `user_prompt` è documentato (`prompt-context.mjs:9-11`).
- Lo è anche la correzione del campo `reason` (`session-end.mjs:9-13`).

### 4.2 Disciplina di test misurata nel kernel

- 998 test in 127 suite, 0 fallimenti, in 7,2 s.
- Copertura: 97,21% di righe, 83,43% di branch, 95,15% di funzioni.
- La CI impone soglie minime di 96/82/94, e si è verificato che falliscano quando vengono violate (`validate.yml:31-43`, `ROADMAP.md` §5.0).
- I test girano con un `HOME` isolato (`ROADMAP.md` §5.0), quindi non dipendono dalla configurazione della macchina di chi li lancia.

### 4.3 Disciplina dei contratti

- I contratti sono chiusi e auto-identificanti, controllati in CI e versionati per aggiunta (`handoff.v2` accanto a v1), mai modificati in place.
- Il validatore rifiuta le keyword non supportate invece di lasciarle passare in silenzio (`lib/foundry.mjs:694-697`). Un validatore che ignora ciò che non capisce dà un falso senso di sicurezza; questo no.

### 4.4 Zero dipendenze a runtime, imposto da convenzione e da `fact-0002`

Il kernel importa solo moduli `node:`. Verifica eseguita: ogni `import` in `hooks/`, `lib/`, `mcp/` e `bin/` è `node:*` oppure relativo. La superficie d'attacco della catena di fornitura del kernel è quindi nulla per costruzione.

### 4.5 Una base di supply chain in CI

- Action fissate per SHA.
- Token a privilegio minimo, con i permessi Pages limitati al job di deploy (`docs.yml:38-49`).
- Una scansione dei segreti senza file esclusi.
- Dependabot per le action.
- Secret scanning e push protection abilitati su GitHub.

### 4.6 La memoria index-first si ripaga da sola

Circa 573 token contro circa 16,2k token caricati in modo eager: un risparmio del 96% (`foundry tokens`).

### 4.7 Check onesti con tre codici di uscita

`fleet-lint`, `review-due` e `doctor` distinguono tre esiti (successo, avviso, errore) invece di un binario che nasconde le zone grigie. La roadmap rende la convenzione universale (§2.3).

### 4.8 Pianificazione autocritica

- `ROADMAP.md` §2.2 tratta esplicitamente il numero di asset come non-progresso.
- §7.1 è un registro dei rischi quantificato.
- §9 è un elenco ragionato di "not now".

### 4.9 Una direzione di dipendenza pulita e a senso unico

Il kernel non conosce alcun vertical. I vertical non importano codice del kernel, quindi un vertical si installa senza le interne del kernel (`action-ledger.mjs:22`).

---

## 5. Punti di debolezza

Le debolezze sono numerate da W1 a W12 come nel rapporto originale. Dove la sessione del maintainer del 2026-11-29/30 ha confermato o cambiato lo stato di un punto, compare un blocco **Aggiornamento verificato**.

### 5.1 W1. L'accoppiamento tra vertical e kernel è invisibile ai test

L'accoppiamento è reale, ma vive nel testo dei prompt.

- I nomi dei tool MCP compaiono per plugin: pmo 35, research 30, oss 18, legal 15, business 15, growth 14, dev 11.
- Gli id dei contratti sono sparsi nei prompt (conteggi in §1.4 del rapporto originale).
- Nessun test verifica che un tool MCP o un id di contratto citato esista davvero: una rinomina nel kernel rompe i vertical in silenzio.
- La coesistenza di `handoff.v1` e `v2` tra plugin è voluta (`CHANGELOG.md:120`). Mostra comunque che una modifica a un contratto si propaga solo modificando a mano i prompt.
- I contratti devono vivere nel kernel (`fact-0015`), quindi ogni contratto di dominio è una modifica del kernel.
- Il versionamento lockstep più gli intervalli caret `^0.x` obbligano a riscrivere ogni manifest a ogni minor (`ROADMAP.md` §2.4).

### 5.2 W2. Accrescimento del kernel

- `lib/foundry.mjs` è un unico modulo di 943 righe che riunisce configurazione, memoria, validazione, I/O degli hook, metriche e override.
- La roadmap aggiunge al kernel parser, un caricatore di pack, un esecutore di check, quattro gate, profili di scala e livelli di connettori.
- Non esiste un confine di modulo né una dichiarazione di API pubblica per `lib/`.

### 5.3 W3. La superficie sempre caricata cresce linearmente con i plugin

- **Misurato:** circa 19,65k token per i 12 plugin abilitati (`foundry tokens`) e circa 21,2k token per tutti e 13 (misura di scratch). Il solo foundry-dev pesa circa 4,1k.
- **Osservato in questa sessione:** delle circa 80 skill Foundry offerte all'agente, **52 erano elencate solo per nome, senza descrizione**. Sono tutte le skill di quality, ops, pmo, economics, legal, oss, ai, data e growth, più quattro di dev. `foundry-init`, `ops:release` e `oss:security-advisory` erano del tutto assenti dall'elenco.
- **Avvertenza:** altri plugin installati (engineering, design, superpowers e altri) condividono il budget dell'elenco, quindi la causa non è solo Foundry. L'effetto è che il matching di auto-trigger per quelle skill è già degradato con 13 plugin.
- **Proiezione (etichettata come tale):** alla media attuale di circa 1,6k token per plugin, 24 plugin abilitati costerebbero circa 39k token. `defaultEnabled:false` attenua il problema solo per chi non abilita il profilo `full`.
- **Nessun budget è imposto:** `validate-assets.mjs` non controlla alcun budget di descrizioni, né per plugin né totale.

### 5.4 W4. Profondità dei test contro ampiezza degli asset

- 10 plugin, 68 agenti e 66 skill non hanno **alcuna verifica comportamentale**. `validate-assets` controlla la struttura: frontmatter, sezioni obbligatorie e naming.
- Non esiste una suite di eval né un fixture golden-task per alcun agente, benché `foundry-ai` distribuisca `build-eval-suite`.
- `validate-assets.mjs` (613 righe), il gate che fa rispettare `AUTHORING.md`, non è a sua volta testato.
- I tre workflow (763 righe) non sono testati.
- Il congelamento 1.0 (§2.1) congelerebbe nomi e comportamenti mai misurati. Il Track E e §2.5 lo riconoscono, ma solo per le promozioni.

### 5.5 W5. Windows

- `AUTHORING.md:31` promette Linux, macOS e Windows.
- Ogni job di CI è `ubuntu-latest` (`validate.yml:22,54,82,104,119`; `docs.yml:22,41`).
- I comandi PowerShell sono **non coperti da gate** su entrambi gli eventi (`CHANGELOG.md:35`).
- Gli hook in forma exec e `path.relative(...).replace(/\\/g,'/')` (`guard-write.mjs:50`) mostrano l'intenzione.
- Il comportamento reale su Windows è **could-not-measure**.

### 5.6 W6. Bus factor 1

- 41 commit di una sola persona, con due grafie della stessa email (`git shortlog -sne`). I commit cadono in due soli giorni di calendario: 2026-09-03 (28) e 2026-11-29 (13).
- Non esiste alcuna issue, PR o fork esterno.
- CODEOWNERS indica un solo account per ogni percorso.
- Non esistono GOVERNANCE o MAINTAINERS, né un piano di successione o di recupero degli accessi.
- `ROADMAP.md` R1 giudica la situazione "existential".

### 5.7 W7. La review non è imposta

- `main` non è protetto e non ha ruleset (`gh api …/branches/main/protection` → 404 "Branch not protected").
- CODEOWNERS è quindi decorativo e i check di CI richiesti non sono davvero richiesti.
- `3b4ef5c` è un **fallimento** di Validate arrivato su `main`.

> **Aggiornamento verificato (2026-11-29/30).** `main` non aveva alcuna protezione di branch, come misurato. La protezione è in corso di aggiunta. Configurazione prevista: **nessuna review obbligatoria**, perché il maintainer è uno solo. Conseguenza: i check di CI richiesti e il blocco di force-push e cancellazione diventano effettivi, ma il requisito di un secondo revisore (Scorecard Code-Review, §8.1) resta insoddisfatto finché non esiste un secondo maintainer.

### 5.8 W8. Il canale di segnalazione delle vulnerabilità è rotto

- `SECURITY.md:5-7` e il link di contatto del template delle issue indirizzano i segnalatori alla segnalazione privata GHSA, che è **disabilitata**.
- L'alternativa è un sito personale.

> **Aggiornamento verificato (2026-11-29/30).** La segnalazione privata era disabilitata mentre `SECURITY.md` indirizza i segnalatori lì. È in corso di abilitazione. Fino alla conferma `enabled:true` dell'API il difetto va considerato aperto.

### 5.9 W9. Integrità delle release

- Tag e commit non sono firmati.
- Le release GitHub hanno 0 asset, senza checksum, SBOM o attestazione di provenienza.
- Il processo è manuale (`publish-release.md`, 334 righe).
- La roadmap implica circa 67 o più release manuali prima della 1.0.

### 5.10 W10. Deriva di versioni e di affermazioni

- Il server MCP dichiara `0.1.0` (`server.mjs:25`) con versione lockstep `0.2.1`.
- Il README dice Node 20+ (`README.md:159`) e `AUTHORING.md:28` dice ≥ 20, benché Node 20 sia a fine vita.
- L'ADR `0004` è citato ma assente.
- Le impostazioni committate abilitano 12 plugin su 13, quindi l'output di `foundry tokens` parla di "78 agents and 80 skills", in disaccordo con 81 e 84 del validatore.

> **Aggiornamento verificato (2026-11-29/30), stato per voce:**
>
> - **Versione del server MCP `0.1.0` (`plugins/foundry-core/mcp/server.mjs:25`): ancora aperta.** Va legata alla versione lockstep, con un test che ne asserisca l'uguaglianza con `plugin.json` `version`.
> - **Soglia minima di Node nel README: corretta nella v0.2.2.** Resta da verificare `AUTHORING.md:28`, non citato tra le correzioni confermate.
> - **ADR `0004`: ora esiste (v0.2.3).** Restano da scrivere gli ADR sui nomi congelati richiesti da §2.5.
> - Il disaccordo tra "78 agents and 80 skills" e 81/84 non è stato citato tra le correzioni confermate: va considerato aperto.

### 5.11 W11. Permessi lato contributore

Il `.claude/settings.json` committato usava `bypassPermissions` insieme ad ampi permessi `npm`, `npx` e `git` (§1.8 del rapporto originale).

> **Aggiornamento verificato (2026-11-29/30), gravità alta.** Il file committato `.claude/settings.json` conteneva `"defaultMode": "bypassPermissions"`. **Rimosso nella v0.2.3.** Chi ha clonato una versione precedente ha ereditato quel default: le impostazioni personali vanno in `settings.local.json`. Gli ampi permessi `npm`, `npx` e `git` non sono citati tra le correzioni confermate e vanno riverificati.

### 5.12 W12. Parser duplicati

- Esistono due tokenizzatori di shell indipendenti: `guard-bash.mjs:18-26` e `action-ledger.mjs:177-211`.
- Il piano M10 di centralizzare i parser nel kernel confligge con la regola dei vertical "nessun import dal kernel" (`action-ledger.mjs:22`). Non è deciso quale delle due prevalga.

---

## 7. Rischi principali e mitigazioni

### 7.1 La scala della roadmap come rischio in sé

| Grandezza | Valore | Fonte |
|---|---|---|
| Milestone numerate | 67 (M01–M67), più E1–E9 e 6 gate | `grep '^#### ' ROADMAP.md` |
| Dimensione di ROADMAP | 3.400 righe, 189 KB | `wc` |
| Nuovi plugin | 11 (da 13 a 24) | §3.3 |
| Nuovi contratti | 6, più 8 decisioni v2 | §4.11, M63 |
| Maintainer | 1 | `git shortlog` |
| Storico di consegna osservato | 41 commit in 2 giorni di calendario; 3 tag | `git log`, `git tag` |
| Stima di throughput | nessuna: la roadmap rifiuta di inventarne una (§5.11), ed è corretto | §5.11 |

**Perché la scala stessa è un rischio**

- **Capacità di review.** Ogni milestone richiede che la stessa persona riveda il suo gate. §5.11 riconosce che il vincolo di risorse serializza il lavoro.
- **Evidenza da practitioner.** Il Track E richiede revisori (un commercialista, un responsabile di pentest, un lead auditor) e progetti esterni che oggi non esistono.
- **Ampiezza prima della profondità.** Il piano allarga di 11 plugin l'ampiezza solo-prompt (W4) prima che i 10 plugin solo-prompt esistenti abbiano un singolo controllo comportamentale.
- **Orizzonte illimitato.** La 1.0 dipende da ogni fase. Le fasi 3–5 dipendono tecnicamente solo dalla fase 1 (§5.1), eppure stanno sul percorso verso la 1.0 per un ordinamento dettato dalla priorità degli sponsor.

L'alternativa strutturale è tagliare la 1.0 a "kernel più i 13 plugin esistenti, con i check" e rilasciare i dipartimenti come incubating dopo la 1.0. Non è nella roadmap (vedi §7.2, rischio 1).

### 7.2 I cinque rischi principali, ordinati, con una mitigazione concreta ciascuno

L'ordinamento è per probabilità × impatto sulla sopravvivenza del progetto fino a una 1.0 affidabile.

#### Rischio 1. Bus factor 1 combinato con una roadmap di 67 milestone

Il progetto si ferma, oppure la 1.0 non arriva mai.

- **Evidenza:** W6, §7.1, R1.
- **Mitigazione concreta:**
  - **Ridimensionare la 1.0** alla fase 1, a M63–M65 e al Track E sui 13 plugin esistenti, spostando le fasi 2–5 in tracce incubating post-1.0.
  - Aggiungere `GOVERNANCE.md` e `MAINTAINERS.md` da `foundry-oss/templates/`, con un successore designato o una regola di archiviazione e il recupero documentato degli accessi a repository e Pages.
  - Reclutare un secondo maintainer prima che arrivi qualsiasi nuovo plugin.
- **Segnale di rilevamento:** `git log --since=30.days --pretty=%an | sort -u | wc -l` < 2 entro il gate 0.3.0.

#### Rischio 2. Canale di segnalazione rotto e review non imposta

Una vulnerabilità segnalata va persa, oppure una modifica sbagliata arriva non rivista.

- **Evidenza:** W7, W8.
- **Mitigazione concreta:**
  - Oggi, in pochi minuti: `gh api -X PUT repos/fedcal/foundry/private-vulnerability-reporting`.
  - Aggiungere un ruleset su `main` che richieda i cinque job Validate e blocchi force-push e cancellazione.
  - Abilitare gli aggiornamenti di sicurezza di Dependabot.
  - Aggiungere un workflow OpenSSF Scorecard (fissato per SHA) così la postura viene misurata a ogni push.
- **Segnale di rilevamento:** `gh api …/private-vulnerability-reporting` → `enabled:true`; `gh api …/rulesets` non vuoto.

> **Aggiornamento verificato (2026-11-29/30).** Entrambe le mitigazioni di base sono in corso: la segnalazione privata è in abilitazione e la protezione di `main` è in aggiunta, senza review obbligatorie (maintainer unico). Il rischio 2 resta aperto finché i due segnali di rilevamento sopra non risultano soddisfatti.

#### Rischio 3. La superficie sempre caricata supera il budget dell'elenco

Già oggi 52 skill sono elencate solo per nome. Le skill smettono di attivarsi automaticamente e abilitare tutto diventa inutilizzabile.

- **Evidenza:** W3.
- **Mitigazione concreta:**
  - Aggiungere a `validate-assets.mjs` un **budget di descrizioni**: un tetto per asset e un tetto di token per plugin (per esempio ≤ 1,5k token, con il valore fissato dalla distribuzione misurata), più un budget totale per il profilo `full`. Far fallire la CI al superamento.
  - Far riportare a `foundry tokens` l'insieme abilitato rispetto all'insieme del validatore.
  - Fare dei profili il percorso di installazione primario.
  - Valutare di fondere in skill gli agenti poco usati.
- **Segnale di rilevamento:** job di CI sul budget e `foundry tokens` per profilo.

#### Rischio 4. Congelare alla 1.0 comportamenti di prompt non testati e un accoppiamento testuale invisibile

- **Evidenza:** W1, W4.
- **Mitigazione concreta:**
  - Aggiungere un **test di integrità dei riferimenti**: ogni nome `mcp__plugin_foundry-core_foundry__*` e ogni `<contract>.v<n>` citato in qualsiasi prompt deve esistere in `mcp/server.mjs` e in `schemas/`. È una fitness function economica.
  - Aggiungere test per `validate-assets.mjs` e `workflows/*.js`.
  - Richiedere un fixture golden-task per ogni agente stabile (con `foundry-ai:build-eval-suite`) come casella di promozione di §2.5 anche per i 13 esistenti, non solo per i nuovi plugin.
  - Migrare i prompt dei vertical a `handoff.v2`.
- **Segnale di rilevamento:** numero di riferimenti nei prompt a id sconosciuti = 0; la tabella di copertura elenca `validate-assets.mjs` e i workflow.

#### Rischio 5. Accrescimento del kernel

Ogni modifica di dominio diventa una modifica del kernel: il raggio d'azione e il churn lockstep crescono e il `lib` di 943 righe diventa il collo di bottiglia.

- **Evidenza:** W2, W12, `fact-0015`.
- **Mitigazione concreta:**
  - Spezzare `lib/foundry.mjs` in moduli (`config`, `memory`, `contracts`, `hookio`, `metrics`, `overrides`) dietro un'unica API pubblica `index.mjs`.
  - Aggiungere un controllo dei confini di import, così che hook, mcp e bin importino solo `lib/index.mjs`.
  - Decidere con un ADR se un vertical possa possedere contratti con namespace nella propria cartella `schemas/` che il kernel valida. L'enforcement resterebbe nel kernel e la proprietà uscirebbe.
  - Risolvere il conflitto tra i parser di M10 e "nessun import dal kernel" prima che M10 inizi.
- **Segnale di rilevamento:** `wc -l plugins/foundry-core/lib/*.mjs` sotto 400 righe ciascuno; controllo dei confini in CI.

#### Rischio 6, appena sotto i primi cinque: Windows

La piattaforma è promessa e mai esercitata, e PowerShell non è coperto da gate, quindi i gate falliscono in modalità fail-open lì (W5). La mitigazione è già pianificata come M04 e M05. Va tenuta per prima sul percorso critico, e fino alla consegna di M05 il README deve dichiarare che Windows non è supportato per le garanzie dei gate.

---

## 8. Open source impeccabile: checklist OpenSSF

Questa sezione valuta il progetto rispetto a due riferimenti OpenSSF: i check di Scorecard e i criteri del badge Best Practices (livello passing). Ogni voce riporta l'esito (pass, fail, could-not-measure o intermedio), l'evidenza e la correzione concreta.

### 8.1 OpenSSF Scorecard, check per check

L'elenco dei check e i livelli di rischio sono stati recuperati nella sessione da `raw.githubusercontent.com/ossf/scorecard/main/docs/checks.md`. Scorecard stesso **non è stato eseguito** (`which scorecard` → not found), quindi **non si dichiara alcun punteggio**. La colonna "Esito" è ciò che è stato misurato.

| Check (rischio) | Esito | Evidenza | Correzione concreta |
|---|---|---|---|
| Binary-Artifacts (High) | probabile pass | `git ls-files`: estensioni binarie = 0 | nessuna |
| Branch-Protection (High) | **fail** | `branches/main/protection` → 404; nessun ruleset | un ruleset con check richiesti, senza force-push e senza cancellazione |
| CI-Tests (Low) | parziale | Validate gira su `pull_request`, ma non esistono PR umane da campionare | flusso basato su PR sotto protezione |
| CII-Best-Practices (Low) | **fail** | nessun badge | registrarsi su bestpractices.dev (§8.2) |
| Code-Review (High) | **fail** | autore unico; push diretti su `main` | protezione più un secondo revisore |
| Contributors (Low) | **fail** | 1 contributor, 1 organizzazione | nessuna correzione immediata: richiede una comunità |
| Dangerous-Workflow (Critical) | pass | nessun `pull_request_target`; nessuna interpolazione di input non fidato in `validate.yml`/`docs.yml` | nessuna |
| Dependency-Update-Tool (High) | pass | `.github/dependabot.yml` (action, npm in `/site`) | abilitare anche gli aggiornamenti di sicurezza di Dependabot (API: disabilitati) e fare il triage delle PR #14–#17 |
| Fuzzing (Medium) | **fail** | nessuno | un test property o fuzz per il tokenizzatore di `guard-bash`, i pattern di `guard-write` e `validate()` |
| License (Low) | pass | Apache-2.0 (API) | nessuna |
| Maintained (High) | could-not-measure | il repository è giovane; 41 commit in 2 giorni | nessuna: si misura col tempo |
| Packaging (Medium) | fail / n/a | nessun workflow di pubblicazione di pacchetti; la distribuzione è una sorgente git del marketplace | un workflow di release, se si vuole il packaging |
| Pinned-Dependencies (Medium) | prevalentemente pass | tutti gli `uses:` fissati per SHA; `npm install -g @anthropic-ai/claude-code@2.1.332` è fissato per versione ma non per hash (job manifests di `validate.yml`) | installare da un lockfile committato, oppure accettare il finding |
| SAST (Medium) | **fail** | nessun workflow CodeQL/Sonar | CodeQL per JavaScript, fissato per SHA |
| SBOM (Medium) | **fail** | nessuno nei sorgenti né nelle release | un SBOM CycloneDX per release (banale per un kernel a zero dipendenze) |
| Security-Policy (Medium) | pass solo sulla carta | `SECURITY.md` esiste | il canale che indica è disabilitato (W8); abilitare la segnalazione privata |
| Signed-Releases (High) | **fail** | 0 asset su tutte e 3 le release; tag non firmati | tarball, checksum e attestazione di provenienza o firma sigstore |
| Token-Permissions (High) | pass | `contents: read` al livello superiore; default del repository `read`; `pages`/`id-token` limitati al deploy | nessuna |
| Vulnerabilities (High) | could-not-measure | il kernel non ha dipendenze; `site/` non è stato interrogato su OSV | `npm audit` / osv-scanner nel job del sito |
| Webhooks (Critical) | could-not-measure | richiede l'API admin degli hook | nessuna da qui: richiede un controllo con permessi admin |

**Totale:** 6 pass, 1 prevalentemente pass, 1 parziale, 8 fail (uno dei quali potrebbe essere n/a), 3 could-not-measure, 1 pass solo sulla carta.

> **Aggiornamento verificato (2026-11-29/30).** Tre righe cambiano con le azioni del maintainer, ma nessuna passa a pass senza una nuova misura:
>
> - **Branch-Protection:** la protezione di `main` è in corso di aggiunta (senza review obbligatorie). Dopo l'applicazione il check va rimisurato con `gh api …/branches/main/protection` o `…/rulesets`; il risultato atteso è un miglioramento parziale, non un pass pieno.
> - **Code-Review:** resta **fail**. Non è prevista alcuna review obbligatoria, perché il maintainer è unico.
> - **Security-Policy:** la segnalazione privata GHSA è in corso di abilitazione. Il check passerà da "pass solo sulla carta" a pass effettivo quando l'API riporterà `enabled:true`.

### 8.2 Badge OpenSSF Best Practices (livello passing), criterio per criterio

Gli ID dei criteri e i livelli MUST/SHOULD/SUGGESTED sono stati recuperati nella sessione da `bestpractices.dev/en/criteria/0`. La formulazione qui sotto è una parafrasi di quella pagina.

| ID | Livello | Esito | Evidenza / lacuna |
|---|---|---|---|
| description_good | MUST | met | README §"The problem it solves", sito Pages |
| interact | MUST | met | installazione nel README, template delle issue |
| contribution | MUST | met | `CONTRIBUTING.md` |
| contribution_requirements | SHOULD | met | "quality bar" in CONTRIBUTING, template PR |
| floss_license | MUST | met | Apache-2.0 |
| floss_license_osi | SUGGESTED | met | Apache-2.0 è approvata OSI |
| license_location | MUST | met | `LICENSE` nella radice |
| documentation_basics | MUST | met | sito `start/`, `concepts/` |
| documentation_interface | MUST | met | sito `reference/`; contratti in `schemas/` |
| sites_https | MUST | probabilmente met | GitHub e GitHub Pages; non sondato |
| discussion | MUST | met (issue) | issue di GitHub; Discussions disattivate |
| english | SHOULD | met | asset in inglese (`CLAUDE.md`) |
| maintained | MUST | met | attività del 2026-11-29 |
| repo_public / repo_track / repo_interim | MUST | met | git pubblico con storia completa |
| repo_distributed | SUGGESTED | met | git |
| version_unique | MUST | met | tag lockstep v0.1.0–v0.2.1 |
| version_semver / version_tags | SUGGESTED | met | SemVer (`ROADMAP.md` §2.4), tag git |
| release_notes | MUST | met | sezioni di `CHANGELOG.md`; le release sono tagliate da esse |
| release_notes_vulns | MUST | met (n/a finora) | nessuna correzione con CVE identificato |
| report_process | MUST | met | template delle issue |
| report_tracker | SHOULD | met | issue di GitHub |
| report_responses | MUST | could-not-measure | non esistono segnalazioni esterne |
| enhancement_responses | SHOULD | could-not-measure | nessuna richiesta esterna |
| report_archive | MUST | met | issue pubbliche |
| vulnerability_report_process | MUST | met sulla carta | `SECURITY.md` |
| vulnerability_report_private | MUST | **a rischio** | le istruzioni indicano la segnalazione privata GHSA, **disabilitata**; l'unica alternativa funzionante è un contatto via sito web |
| vulnerability_report_response | MUST | could-not-measure / n/a | nessuna segnalazione in 6 mesi |
| build | MUST | met | `node --test`, build del sito |
| build_common_tools / build_floss_tools | SUGGESTED / SHOULD | met | Node, npm |
| test | MUST | met | 998 test, eseguiti come documentato in `CLAUDE.md` e CONTRIBUTING |
| test_invocation | SHOULD | met | `node --test` |
| test_most | SUGGESTED | met per il codice (97,21% righe / 83,43% branch); non met per gli asset prompt | W4 |
| test_continuous_integration | SUGGESTED | met | `validate.yml` |
| test_policy | MUST | met (kernel) | CONTRIBUTING:38 "add a test that fails without your change" |
| tests_are_added | MUST | met | 0.2.0/0.2.1 hanno aggiunto test (`ROADMAP.md` §5.0) |
| tests_documented_added | SUGGESTED | met | casella nel template PR |
| warnings | MUST | **non met / debole** | solo `node --check`; nessun linter (ESLint è FLOSS e adatto) |
| warnings_fixed | MUST | n/a finché non esiste un linter | nessuna |
| warnings_strict | SUGGESTED | non met | nessuna |
| know_secure_design / know_common_errors | MUST | met | design dei gate, ambito di `SECURITY.md`, note fail-open negli hook |
| crypto_published / crypto_call / crypto_floss / crypto_keylength / crypto_working / crypto_weaknesses / crypto_pfs / crypto_password_storage / crypto_random | MUST/SHOULD | n/a | nessuna funzione crittografica oltre l'hashing di `node:crypto` per le impronte |
| delivery_mitm | MUST | met | GitHub su HTTPS/SSH |
| delivery_unsigned | MUST | met | nessun hash recuperato via HTTP |
| vulnerabilities_fixed_60_days | MUST | could-not-measure | dipendenze di `site/` non verificate qui; il kernel non ne ha |
| vulnerabilities_critical_fixed | SHOULD | could-not-measure | nessuna |
| no_leaked_credentials | MUST | met | job `secrets` in CI, push protection attiva |
| static_analysis | MUST | **non met** | nessun SAST; giustificare come n/a oppure aggiungere CodeQL |
| static_analysis_common_vulnerabilities / _often | SUGGESTED | non met | nessuna |
| static_analysis_fixed | MUST (n/a ammesso) | n/a | nessuna |
| dynamic_analysis / _enable_assertions | SUGGESTED | non met | nessun fuzzing |
| dynamic_analysis_unsafe | SUGGESTED | n/a | linguaggio memory-safe |
| dynamic_analysis_fixed | MUST (n/a ammesso) | n/a | nessuna |

**MUST bloccanti per il badge passing** (secondo questa lettura):

- `warnings`: aggiungere un linter (ESLint).
- `static_analysis`: aggiungere CodeQL, oppure presentare una giustificazione n/a.
- `vulnerability_report_private`: abilitare la segnalazione privata GHSA così che le istruzioni pubblicate funzionino.

Tutto il resto è met, n/a o could-not-measure. Questa è una valutazione, non un risultato certificato.

> **Aggiornamento verificato (2026-11-29/30).** `vulnerability_report_private` è il solo MUST bloccante che il maintainer sta già chiudendo: la segnalazione privata è in corso di abilitazione. Resta da rivalutare dopo la conferma `enabled:true`. `warnings` e `static_analysis` non risultano toccati dalle azioni confermate e restano bloccanti.

### 8.3 Checklist di ciò che manca

Ogni voce è una casella da spuntare. Lo stato dopo le verifiche del maintainer del 2026-11-29/30 è indicato dove cambia.

- [ ] **Segnalazione privata delle vulnerabilità abilitata.** Era disabilitata e `SECURITY.md` ne dipende. *Stato: in corso di abilitazione.*
- [ ] **Un ruleset su `main`**: i cinque check Validate richiesti, nessun force-push e nessuna cancellazione, così che CODEOWNERS abbia effetto. *Stato: protezione in corso di aggiunta, senza review obbligatorie (maintainer unico).*
- [ ] **Aggiornamenti di sicurezza di Dependabot abilitati**, e triage delle PR Dependabot aperte #14–#17.
- [ ] **Un workflow OpenSSF Scorecard fissato per SHA**, con il badge nel README.
- [ ] **SAST** (CodeQL per JS) e un passo di linter.
- [ ] **Un test fuzz o property** per il tokenizzatore di `guard-bash`, i pattern dei segreti in `guard-write` e `validate()`.
- [ ] **Tag firmati** (SSH o GPG) e, idealmente, commit firmati.
- [ ] **Un workflow di release** che alleghi un tarball dei sorgenti, un checksum SHA-256, un SBOM CycloneDX e un'attestazione di provenienza della build.
- [ ] **`GOVERNANCE.md`, `MAINTAINERS.md` e `SUPPORT.md`**, generati dai `foundry-oss/templates/` del progetto stesso, con una regola di successione e di archiviazione.
- [ ] **Una decisione DCO o CLA** registrata. Oggi non esiste, e un progetto Apache-2.0 senza di essa si affida alla convenzione inbound=outbound.
- [ ] **Una matrice di CI su Windows, Linux e macOS** (M04), oppure una dichiarazione nel README che Windows non è supportato per le garanzie dei gate fino ad allora.
- [ ] **La versione del server MCP legata alla versione lockstep** (`server.mjs:25`), con un test che asserisca l'uguaglianza con `version` di `plugin.json`. *Stato: ancora aperta.*
- [ ] **La soglia minima di Node aggiornata** in `README.md:159` e `AUTHORING.md:28`. *Stato: README corretto nella v0.2.2; `AUTHORING.md:28` da riverificare.*
- [ ] **Il `.claude/settings.json` committato non più con default `bypassPermissions` per i contributor.** Spostare le impostazioni personali in `settings.local.json`. *Stato: `"defaultMode": "bypassPermissions"` rimosso nella v0.2.3.*
- [ ] **Test per `scripts/validate-assets.mjs` e `workflows/*.js`.**
- [ ] **Un test di integrità dei riferimenti** che copra i tool MCP e gli id di contratto citati nei prompt, più la migrazione dei prompt dei vertical a `handoff.v2`.
- [ ] **Un budget della superficie di descrizioni** imposto in `validate-assets.mjs`.
- [ ] **`docs/adr/`** con l'ADR `0004` e gli ADR sui nomi congelati richiesti da §2.5. Foundry distribuisce `write-adr` ma non ha ADR propri. *Stato: ADR `0004` ora esiste (v0.2.3); restano gli ADR sui nomi congelati.*
- [ ] **Una promessa di compatibilità** in `CHANGELOG.md` (issue #13, M64).
- [ ] **Discussions o un altro canale di supporto**, così che le domande d'uso non finiscano nelle issue.
- [ ] **Registrazione del badge OpenSSF Best Practices** (could-not-measure finché non viene presentata).
