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

