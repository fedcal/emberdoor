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

