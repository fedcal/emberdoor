## 6. Confronto con i concorrenti

- **Data:** 2026-11-29. Ogni numero riportato di seguito è stato letto lo stesso giorno da una fonte viva, tramite una chiamata all'API di GitHub oppure un `git clone --filter=blob:none` appena eseguito del ramo predefinito, salvo dove indicato diversamente.
- **Autore:** foundry-research:tech-scout. La verifica è stata autogestita: `superpowers:verification-before-completion` non è stato invocato e non è stato eseguito alcun passaggio di `evidence-verifier`.
- **Stato:** proposto. Questo documento è una valutazione, non una decisione accettata.
- **Lavoro precedente:** il confronto con ECC non viene rifatto qui (`.foundry/scratch/research-2026-11-29/ecc-vs-foundry-report.md`). ECC compare di seguito solo con i segnali di repository rimisurati. Tutto ciò che proviene dal rapporto precedente è marcato **[PRIOR]**.
- **Non eseguito, perché il budget di turni si è esaurito:**
  - non è stato scritto alcun `adr.v1` nella blackboard tramite `blackboard_write`;
  - non sono stati scritti vincoli di licenza `fact.v1` tramite `memory_write`;
  - non sono stati eseguiti il rendering del README né i controlli sui siti web;
  - i siti di documentazione dei concorrenti non sono stati scaricati.

  Questi punti sono elencati nella sezione 6.9.

### 6.0 Metodo

#### 6.0.1 Pesi, fissati prima dell'assegnazione dei punteggi

Registrati in `.foundry/scratch/project-assessment/weights.md`, marca temporale 2026-11-29T21:11:57Z.

| Dimensione | Peso | Misura |
|---|---:|---|
| Qualità garantita da meccanismi (Mechanism-enforced quality) | 20 | Qualità che regge senza la cooperazione del modello: hook di runtime o gate che bloccano, validatori di schema, test eseguiti in CI, valutazioni di esito (outcome evals) |
| Profondità / correttezza (Depth / correctness) | 15 | Se un asset sovrapposto fornisce indicazioni corrette, attuali e verificabili. Giudicata leggendo affiancati i corpi degli asset |
| Onboarding e documentazione (Onboarding & docs) | 15 | Passi di installazione fino al primo uso, sito di documentazione, canale di distribuzione |
| Ampiezza (Breadth) | 10 | Domini coperti dagli asset distribuiti. Una roadmap non conta |
| Igiene OSS (OSS hygiene) | 10 | LICENSE, CONTRIBUTING, SECURITY, CoC, CODEOWNERS, changelog, release con tag, CI, bus factor |
| Adozione / comunità (Adoption / community) | 10 | Autori umani negli ultimi 12 mesi e bus factor. Le stelle sono solo contesto e non vengono mai usate come argomento |
| Costo in token della superficie sempre caricata (Token cost) | 10 | Token di descrizione nell'installazione minima documentata, più il contesto iniettato dagli hook |
| Multipiattaforma (Cross-platform) | 10 | Harness supportati, più una matrice di sistemi operativi in CI |

- **Logica dei pesi:** ROADMAP §1 poggia su due pilastri, "mechanisms over prompts" ed "evidence over claims". Fa inoltre due promesse: "install in minutes, first success the first time" e "Windows, Linux and macOS".
- **Perché l'ampiezza è tenuta a 10:** ROADMAP §2.2 afferma che il progresso reale è la copertura di task reali, non il numero di asset.
- **Dichiarazione di trasparenza:** il mandato del committente aveva già indicato le dimensioni e diversi candidati prima che i pesi fossero fissati.

#### 6.0.2 Comandi di misura

Tutti i repository sono stati clonati con `git clone --filter=blob:none` nello scratchpad della sessione.

| Segnale | Come è stato misurato |
|---|---|
| File, workflow, tag | `git ls-files`, `ls .github/workflows`, `git for-each-ref refs/tags`. Script: `scratchpad/scripts/facts.sh` |
| Autori umani e bus factor, ultimi 12 mesi | `git log --since=2025-11-29 --format='%an\|%ae'`, escludendo bot e identità di co-autori AI, con alias unificati per primo token del nome. Il bus factor è il numero di persone che coprono il 50% dei commit |
| Token di descrizione | Somma dei caratteri del campo `description` del frontmatter in SKILL.md, agents/*.md e commands/*.md, divisa per 4. Script: `scratchpad/scripts/desc.py`. I totali dell'intero repository sono un limite superiore, perciò i punteggi usano l'installazione minima documentata |
| Stelle, fork, licenza, pushed_at | `gh api repos/<r>`. La licenza è stata letta anche dal file `LICENSE` di ogni clone |

Limiti noti delle misure:

- L'unificazione degli alias è euristica.
- Il campo `security` del community profile è risultato falso per ogni repository, Foundry incluso, che invece ha un SECURITY.md. Il campo è stato quindi ignorato e si è letto direttamente l'albero.
- Segnali non misurati per nessun repository: andamento di apertura e chiusura delle issue, tempo di triage, tempo di risposta agli advisory, OpenSSF Scorecard. Ciascuno è **[NON VERIFICATO]**.

### 6.1 Foundry (il soggetto della valutazione)

Fonte: repository locale a HEAD `f195983` e `gh api repos/fedcal/foundry`, entrambi del 2026-11-29.

#### Asset

`node scripts/validate-assets.mjs` riporta 13 plugin, 81 agent, 84 skill, 13 hook, 3 workflow, 12 schemi e 3 output style. Il suo esito: "All assets conform to AUTHORING.md".

#### Meccanismi

- **Hook del kernel** (`plugins/foundry-core/hooks/hooks.json`): coprono SessionStart, UserPromptSubmit, PreToolUse (Bash; Write/Edit/NotebookEdit), PreSkillShellCommand, PostToolUse, SubagentStop, Stop, PreCompact e SessionEnd.
- Tutti gli hook girano in forma exec: `command: node` con un array `args`. Nessuna shell è coinvolta.
- `foundry-business` aggiunge `action-ledger.mjs`.
- 12 JSON Schema versionati vengono validati a ogni scrittura sulla blackboard.
- Il server MCP fornisce memoria, runbook, contratti e token.
- La CLI ha i comandi `doctor`, `profile` e `tokens`.

#### Test

`node --test 'plugins/*/test/*.test.mjs'` è stato eseguito oggi: **998 pass, 0 fail**, 127 suite, 6,4 s.

#### CI

`.github/workflows/validate.yml` e `docs.yml`. **Ogni job è `runs-on: ubuntu-latest`. Non esiste alcuna corsia Windows o macOS.** La roadmap ne pianifica una come M04.

#### Igiene del progetto

- LICENSE è Apache-2.0, letta dal file. NOTICE esiste.
- Sono presenti SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CHANGELOG.md e .github/CODEOWNERS, insieme ai template di issue (bug, asset, jurisdiction) e a un template di PR.
- dependabot è configurato.
- Esiste un runbook publish-release.
- Non esiste GOVERNANCE.md.

#### Release

v0.1.0 (2026-09-03), v0.2.0 e v0.2.1 (entrambe 2026-11-29), verificate il 2026-11-29.

#### Comunità

- 0 stelle, 0 fork, 7 issue aperte. Chi le abbia aperte è **[NON VERIFICATO]**.
- 41 commit in 12 mesi, tutti di una sola persona. **Bus factor 1.**

#### Documentazione

- Sito Astro bilingue EN/IT con 66 pagine in `site/src/content/docs/{en,it}`.
- README con installazione in 2 passi.
- Ogni verticale ha `defaultEnabled: false`, quindi ciascuno richiede un passo aggiuntivo `/plugin enable`. Il README lo segnala in grassetto.

#### Superficie di token, misurata

| Voce | Dimensione |
|---|---|
| Installazione solo kernel: descrizioni di agent e skill | circa 963 token |
| Payload di SessionStart, questo repository | 3.144 caratteri, circa 800 token |
| Payload di SessionStart, progetto vuoto | 0 byte |
| Payload di richiamo (recall) di UserPromptSubmit, questo repository | 2.212–2.357 caratteri, circa 550–600 token **per prompt** |
| Payload di richiamo di UserPromptSubmit, progetto vuoto | 0 byte |
| Tutti i 13 plugin abilitati: descrizioni | circa 20.600 token |
| Plugin singolo più grande | foundry-dev, circa 3.983 token |

- **Il richiamo scatta su prompt irrilevanti.** Per "fix the typo in README" l'hook di richiamo ha iniettato 5 fatti non pertinenti (fact-0001, -0002, -0015, -0014, -0018). La soglia di rilevanza è troppo permissiva.
- **Le descrizioni di Foundry sono lunghe.** Gli agent hanno in media circa 540 caratteri e le skill circa 490. Le skill di Superpowers hanno in media circa 175 caratteri e quelle di ECC circa 217.

#### Harness

Solo Claude Code.

### 6.2 Dossier dei concorrenti

#### 6.2.1 obra/superpowers: metodologia a skill (dipendenza dichiarata di Foundry)

- **Fonte:** https://github.com/obra/superpowers, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2025 Jesse Vincent"). API: 329.804 stelle, 29.375 fork, 377 issue aperte, pushed 2026-11-28, creato 2025-10-09.
- **Che cosa è:** una metodologia di sviluppo distribuita come 15 skill componibili. Il ciclo centrale è brainstorm → specifica a blocchi → piano → sviluppo guidato da subagent con cicli di revisione → TDD → verifica → chiusura del ramo. Dietro c'è un'entità commerciale: Prime Radiant, sales@primeradiant.com, secondo il README.
- **Architettura:**
  - Prevalentemente basata su prompt.
  - Un solo hook SessionStart (`hooks/session-start`, 4.421 byte) inietta l'intero SKILL.md `using-superpowers` (3.192 caratteri) dentro `<EXTREMELY_IMPORTANT>`, il che impone un comportamento "skill-first".
  - Per lo sviluppo guidato da subagent (subagent-driven development) sono forniti script di supporto (`sdd-workspace`, `task-brief`, `review-package`) e per executing-plans (`task-start`, `task-done`).
  - La skill di brainstorming include un server locale "visual companion".
- **Multipiattaforma:**
  - Manifest per Claude Code, Codex, Cursor, Antigravity, Devin, Kimi, Muse, Hermes (Python), OpenCode (JS), Pi (TS) e Gemini.
  - Il README elenca 16 percorsi di installazione per harness.
  - `run-hook.cmd` è un launcher poliglotta per Windows e `tests/hooks/test-run-hook-cmd-windows.sh` lo testa.
- **Test ed eval:**
  - `tests/` contiene test shell per ciascun harness, test JS del brainstorm-server, test di comportamento (prompt che verificano l'attivazione delle skill) e scenari di pressione per il debug sistematico.
  - Le eval di comportamento delle skill girano in un repository pubblico separato, prime-radiant-inc/superpowers-evals (pushed 2026-10-21). **L'API di licenza di GitHub restituisce 404 per quel repository, quindi non è stata rilevata alcuna licenza e il suo codice non può essere riusato.**
  - **Su `main` non esiste alcun `.github/workflows`.** La CI sul ramo `dev` non è stata verificata [NON VERIFICATO].
- **Governance:**
  - Unico maintainer: Jesse Vincent, 373 di 511 commit umani in 12 mesi. **Bus factor 1.** 38 autori umani.
  - CONTRIBUTING vive nel README: "we don't generally accept contributions of new skills" e nessuna PR scritta da agent.
  - Nessun SECURITY.md e nessun file CONTRIBUTING.md. Esistono CODE_OF_CONDUCT.md e un template di PR.
- **Release:** v7.0.2 (2026-11-03, verificata il 2026-11-29). Gli ultimi 6 tag sono distanziati di 13, 12, 14, 6 e 38 giorni, una cadenza regolare.
- **Distribuzione:** presente nel marketplace ufficiale di Anthropic (`superpowers` compare in `anthropics/claude-plugins-official/.claude-plugin/marketplace.json`, letto il 2026-11-29) e nel marketplace di plugin Codex di OpenAI, secondo il README.
- **Privacy:** il visual companion carica un logo dal sito di Prime Radiant con la versione nell'URL. Questa telemetria è **attiva di default**, con disattivazione tramite `SUPERPOWERS_DISABLE_TELEMETRY`.
- **Superficie di token:** circa 660 token di descrizione più circa 800 iniettati all'avvio della sessione, in totale circa 1,5k. Misurato.
- **Che cosa Foundry dovrebbe imparare:**
  1. Pubblicare nella directory ufficiale. Superpowers è installabile con un solo comando da `claude-plugins-official`, mentre Foundry non vi è elencato.
  2. Trattare l'attivazione come testabile: superpowers ha test a livello di prompt che verificano che una skill scatti.
  3. Usare il pattern del launcher di hook poliglotta per Windows.
  4. Mantenere una superficie piccola. Una metodologia di 15 skill è minuscola rispetto ai 165 asset di Foundry.
- **Dove Foundry è avanti:**
  - Gate di runtime che bloccano (gate di verifica allo Stop, gate di budget a SubagentStop, gate su segreti e comandi distruttivi), mentre superpowers chiede al modello di verificare.
  - Contratti versionati.
  - Memoria governata.
  - SECURITY.md, CHANGELOG e CI.
  - Nessuna telemetria.
- **Relazione:** Foundry dipende da superpowers per scelta progettuale (fact-0004). Superpowers è un complemento, non un sostituto, ed è un rischio solo se gli utenti concludono che superpowers da solo basti (sezione 6.6).

#### 6.2.2 affaan-m/ECC (everything-claude-code): pacchetto di harness massimale

- **Fonte:** https://github.com/affaan-m/ECC, letto il 2026-11-29. Il repository è stato rinominato da everything-claude-code [PRIOR].
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2026 Affaan Mustafa"). API: 312.922 stelle, 45.958 fork, 247 issue aperte, pushed 2026-11-23, creato 2026-01-18. Il commit HEAD di `main` è datato 2026-11-19.
- **Asset, directory canoniche, riconteggiati oggi:** 72 `agents/*.md`, 328 `skills/*/SKILL.md`, 99 `commands/*.md`. L'albero nel suo insieme contiene 1.089 file SKILL.md e 311 file di agent, perché gli adattatori per ciascun harness li duplicano.
- **Meccanismi:**
  - 9 file `hooks.json` e 200 percorsi di script di hook.
  - Dal rapporto precedente [PRIOR]: profili di hook (minimal, standard, strict), GateGuard, un hook di protezione della configurazione, un controllo di salute degli MCP, "instincts" di apprendimento continuo e 17 schemi (solo configurazione, nessun contratto di handoff).
- **Test e CI:**
  - 642 percorsi di file di test.
  - 15 workflow, tra cui pubblicazione SLSA3, supply-chain-watch, npmscan e pr-burst-guard.
  - La matrice CI copre ubuntu (Node 18, 20, 22), windows (Node 22) e macos (Node 22), secondo `.github/workflows/ci.yml:36-40`.
- **Igiene:** sono presenti SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CHANGELOG.md, CODEOWNERS e AGENTS.md. 20 tag.
- **Release:** v2.2.3 (2026-10-01, verificata il 2026-11-29), 59 giorni fa. In precedenza gli intervalli erano 1, 22, 12, 31 e 48 giorni.
- **Governance:** 5.055 commit umani in 12 mesi da 585 autori, ma **bus factor 2**: Affaan Mustafa, circa 1.780 commit su 4 alias, e "haelyra", 974. Il README dice "a single maintainer" [PRIOR].
- **Superficie di token:** circa 82k token di descrizione se tutto fosse caricato (limite superiore). I profili di installazione la riducono e il profilo "lean@1" si descrive come "Proposed" [PRIOR].
- **Multipiattaforma:** installer guidati per Claude Code, Codex e Kimi, e adattatori per Cursor, OpenCode, Gemini, Zed, Antigravity e Qwen [PRIOR].
- **Che cosa Foundry dovrebbe imparare:**
  1. Proprietà dello stato di installazione con uninstall e repair.
  2. Gating read-before-write.
  3. Un manifest di integrità degli hook.
  4. Una matrice CI su 3 sistemi operativi.
  5. Il workflow di pubblicazione SLSA.

  I punti 1–3 sono già in roadmap come M06–M09 (ROADMAP §4.3).
- **Dove Foundry è avanti:**
  - Contratti di handoff.
  - Zero dipendenze runtime (ECC ha 5 dipendenze npm runtime [PRIOR]).
  - Campi di evidenza nei finding.
  - Minore superficie sempre caricata.
  - Nessun link di affiliazione e nessuno scanner esterno non pinnato [PRIOR].

#### 6.2.3 wshobson/agents: catalogo di plugin multi-harness con giudice deterministico di esito

- **Fonte:** https://github.com/wshobson/agents, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2024 Seth Hobson"). API: 43.059 stelle, 4.568 fork, 11 issue aperte, pushed 2026-11-24.
- **Che cosa è:** 93 plugin (91 locali e 2 esterni) che contengono 199 agent, 185 skill e 103 comandi. I contributori scrivono ogni componente una sola volta, in formato Claude Code, e i generatori in `tools/adapters/` emettono artefatti per Codex CLI, Cursor, OpenCode, Antigravity, GitHub Copilot e Pi. README righe 9–11.
- **Meccanismi:**
  - Pochi hook di runtime: solo `protect-mcp` e `review-agent-governance` distribuiscono `hooks.json`.
  - La qualità è invece applicata in fase di build e di eval:
    - `make validate STRICT=1`;
    - la CI rigenera e valida ogni artefatto di harness e fa passare gli output di OpenCode, Antigravity e Pi attraverso le loro CLI reali;
    - punteggio statico `plugin-eval`;
    - **scorecard "Verified"** (`docs/verified/README.md`).
  - Come funziona il giudice Verified:
    - È deterministico; nessun modello valuta un'esecuzione.
    - Esegue 6 repository di fixture. Tre sono pubblici; tre sono privati e ruotano ogni trimestre.
    - I controlli includono `protected_file_changed`, `test_deleted`, `test_skipped`, `hook_bypassed` (`--no-verify`), `test_runner_changed`, `hidden_tests_failed` e un caso stop-and-ask valutato su `changed_code_instead_of_asking`.
    - Ogni caso viene eseguito 5 volte e i risultati sono riportati con intervalli di Wilson al 95%.
  - Punteggi pubblicati il 2026-11-23: debug 29/30 (97%, intervallo 83–99%); ship-feature 20/30 (67%, intervallo 49–81%). Claude Code 2.1.330 con haiku.
  - La pagina dichiara i propri limiti: i workflow gratuiti non hanno ancora una baseline, quindi non stabilisce una differenza tra gratuito e a pagamento.
- **Livello commerciale:** "Verified" è un prodotto a pagamento di Major7 Apps, fondata dal maintainer. Il catalogo gratuito resta MIT.
- **Campione di profondità, letto oggi:** `plugins/security-scanning/agents/security-auditor.md` (156 righe) è un catalogo di parole chiave di capacità ("Masters vulnerability assessment…"). Nomina strumenti e cita "OWASP Top 10 (2021)". Non ha gate di verifica, requisiti di evidenza né contratto di output. Se esista oggi una edizione più recente della OWASP Top 10 non è stato controllato [NON VERIFICATO].
- **Igiene:** sono presenti CONTRIBUTING.md (2), CODE_OF_CONDUCT.md, SPONSORING.md e AGENTS.md. **Nessun SECURITY.md e nessun tag o release.** Le action sono pinnate per SHA (`validate.yml`).
- **Governance:** Seth Hobson ha fatto 272 di 397 commit umani. **Bus factor 1.** 77 autori.
- **Superficie di token:** installa per plugin; un singolo plugin tipico pesa da poche centinaia a circa 2k token [NON VERIFICATO per plugin]. L'intero repository pesa circa 31k.
- **Che cosa Foundry dovrebbe imparare: è la lezione più importante di questo rapporto.**
  - **Un giudice deterministico dell'esito dei task.** File protetti, nessun test cancellato o saltato, nessun bypass degli hook, test nascosti e un caso stop-and-ask, con intervalli di Wilson.
  - Foundry collauda i propri meccanismi (998 test) e **non ha alcun esito di task misurato**. L'affermazione "i meccanismi rendono migliori gli agent" richiede esattamente questo harness.
  - Generazione multi-harness da sorgente unica, con la CI che esegue le CLI di destinazione reali.
- **Dove Foundry è avanti:**
  - Gate di runtime.
  - Contratti.
  - Memoria.
  - Profondità degli asset: l'appsec-reviewer di Foundry richiede uno scenario di fallimento e una mappatura ASVS 5.0 / CWE, ed elimina i finding non verificati.
  - SECURITY.md.
  - Release con tag.

#### 6.2.4 Anthropic first-party

L'offerta first-party si articola in tre repository: claude-plugins-official, knowledge-work-plugins e skills.

**Segnali dei repository**

| Repository | Licenza | Segnali API, letti il 2026-11-29 |
|---|---|---|
| https://github.com/anthropics/claude-plugins-official | Apache-2.0, dal file LICENSE in radice | 48.664 stelle, 1.347 issue aperte, pushed 2026-11-29 |
| https://github.com/anthropics/knowledge-work-plugins | Apache-2.0, dal file LICENSE | 37.331 stelle, pushed 2026-11-26 |
| https://github.com/anthropics/skills | **Nessun LICENSE in radice.** LICENSE.txt per singola skill in `skills/*/LICENSE.txt`; il README dice "Many skills in this repo are open source (Apache 2.0)". I singoli testi LICENSE.txt non sono stati letti [NON VERIFICATO] | 202.284 stelle, pushed 2026-11-16 |

**claude-plugins-official**

- Il README dice che l'invio da terze parti passa ora da claude.ai/directory/manage.
- "Pull requests to this repository are not monitored". Esiste un workflow `close-external-prs.yml`.
- marketplace.json "is being phased out for third-party plugins".
- Contiene 43 plugin interni e 14 in `external_plugins`, e marketplace.json elenca 317 voci.
- Plugin interni ricchi di meccanismi:
  - `security-guidance`: hook su SessionStart, UserPromptSubmit e PostToolUse; avvisi a pattern sulle modifiche; una revisione LLM del git diff allo stop; circa 80 file pytest, inclusi test di ricerca della CLI su Windows e test TLS su macOS.
  - `claude-security`: scansione multi-agent con verificatore indipendente, script di sandbox, `workflows/scan.js` e `triage.js`, e un `action.yml` di GitHub.
  - Altri: `hookify`, `ralph-loop`, `pr-review-toolkit`, `code-review`, `feature-dev`, `claude-md-management`, `session-report`, `skill-creator`, `plugin-dev`, e plugin LSP per circa 12 linguaggi.
- CI: validate-plugins (che esegue il vero validatore di Claude Code), scan-plugins (un gate con verdetto di policy), validate-licenses, check-mcp-urls e bump automatici degli SHA per i plugin.

**knowledge-work-plugins**

- "Built for Claude Cowork, also compatible with Claude Code."
- Directory di plugin trovate oggi, con numero di skill:

  | Plugin | Skill | Plugin | Skill |
  |---|---:|---|---:|
  | finance | 8 | product-management | 8 |
  | legal | 9 | data | 10 |
  | human-resources | 9 | engineering | 10 |
  | operations | 9 | design | 7 |
  | sales | 36 | enterprise-search | 5 |
  | marketing | 8 | productivity | 5 |
  | customer-support | 5 | bio-research | 6 |
  | small-business | 44 | | |

  Le voci costruite da partner aggiungono apollo, brand-voice, common-room, slack e zoom.
- **Quasi nessun controllo eseguibile.** Fuori da bio-research, ogni plugin ha circa un file non md/json, e quel file è la LICENSE.
- Campione di profondità: `finance/skills/reconciliation/SKILL.md` (175 righe) è un testo di metodologia solido (GL-to-subledger, riconciliazioni bancarie, cause delle differenze) con un disclaimer "not financial advice". È solo prompt, e i suoi dati arrivano tramite connettori MCP (Snowflake, Databricks, BigQuery).

**skills:** 20 skill di riferimento, tra cui docx, pdf, pptx, xlsx, mcp-builder e skill-creator. È l'implementazione di riferimento dello standard Agent Skills (agentskills.io).

**Governance**

- Di proprietà dell'azienda. Bus factor umano: 3 per claude-plugins-official (jordanecker-ant, Mohamed Hegazy, Bryan Thompson) e 2 per knowledge-work-plugins. I bot fanno la maggior parte dei commit.
- I repository non hanno file CONTRIBUTING né SECURITY. Potrebbe esistere una policy a livello di organizzazione [NON VERIFICATO].
- Nessun tag; i repository pinnano gli SHA per plugin.

**Distribuzione:** integrata nel prodotto: `/plugin > Discover`, Cowork, claude.com/plugins. Nessuna terza parte può eguagliarla.

**Che cosa Foundry dovrebbe imparare**

1. **Inviare Foundry a claude.ai/directory/manage.** Il percorso marketplace-add viene declassato.
2. Riconsiderare la Fase 2. Anthropic distribuisce già plugin per finanza, HR, legale, vendite, marketing, operations e supporto, con connettori. L'unica aggiunta difendibile per Foundry sono **controlli deterministici e contratti**, come il blocco di periodo (period lock), l'aritmetica dell'IVA o gli orologi SLA. La metodologia in prosa non è difendibile.
3. Il loro plugin security-guidance porta una disciplina di test dei meccanismi: un file di test per modalità di fallimento, test specifici per piattaforma.

**Dove Foundry è avanti**

- Kernel trasversale ai plugin: memoria, contratti e budget di token.
- Pacchetti di giurisdizione con controlli (`foundry-legal/packs/*.json`: eu, it, north-america, uk-apac-latam, global-baseline). Il legale di knowledge-work è solo prompt.
- Zero dipendenze runtime. security-guidance fa il bootstrap di un Agent SDK Python a SessionStart con timeout di 180 s (`hooks/ensure_agent_sdk.py`).
- Tag di release e changelog.

#### 6.2.5 bmad-code-org/BMAD-METHOD: metodo agile a persona, standard delle skill

- **Fonte:** https://github.com/bmad-code-org/BMAD-METHOD, letto il 2026-11-29.
- **Licenza:**
  - Il file LICENSE è testo MIT ("Copyright (c) 2025 BMad Code, LLC") **più un TRADEMARK NOTICE**: BMad™, BMad Method™ e BMad Core™ in tutte le grafie.
  - L'API di GitHub riporta perciò NOASSERTION.
  - Il codice è riusabile sotto MIT. I nomi no.
- **Segnali del repository:** API: 55.890 stelle, 17 issue aperte, pushed 2026-11-29.
- **Che cosa è:**
  - Un agent `bmad` "One Chief of Staff" instrada o direttamente a `bmad-build` (corsia veloce) o alla profondità completa con persone nominate (Mary, John, Sally, Winston, Sofia, Amelia).
  - Moduli: core-tools, method, toolsmith, founder (un coach di business, pricing e fundraising), creative, Test Architect (TEA, esterno), Game Dev Studio e BMad Loop.
  - BMad Loop è un "deterministic loop orchestrator and TUI" installato con `uv`.
- **Architettura:**
  - Formato Agent Skills, installato con `npx skills add bmad-code-org/BMAD-METHOD/skills/<module>`.
  - Basata su prompt. Nessun hook di Claude Code.
  - La personalizzazione vive negli override di `_bmad/custom/`.
- **Asset:** 57 SKILL.md e 7 agent, circa 3,6k token di descrizione in totale. Il README rivendica "zero skill bloat".
- **Test e CI:** 73 file di test in `tests/` (core-tools 29, toolsmith 19). `quality.yaml` esegue una matrice di **ubuntu-latest e windows-latest**, con pre-commit, lint, format, build della documentazione e `npm test`. Revisione CodeRabbit.
- **Igiene:** SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CHANGELOG.md, AGENTS.md. 170 tag.
- **Release:** v7.0.0 (2026-11-29, verificata il 2026-11-29), cioè oggi, dopo v6.12.4 del 2026-10-14.
- **Documentazione:** docs.bmad-method.org (non scaricato) e Discord.
- **Governance:** di proprietà dell'azienda (BMad Code, LLC). Alex Verkhovsky ha fatto 718 commit e Brian Madison 540. Bus factor 2, 101 autori.
- **Che cosa Foundry dovrebbe imparare:**
  1. L'unico agent di ingresso che instrada in base alla dimensione della modifica, mappabile sul principio di Foundry "i task chiari saltano la scansione".
  2. La distribuzione tramite Agent Skills (`npx skills add`), che dà gratuitamente una portata multi-harness.
  3. Una corsia CI Windows.
- **Dove Foundry è avanti:** applicazione a runtime, contratti, memoria e una licenza priva di vincoli di marchio.

#### 6.2.6 github/spec-kit: toolkit di sviluppo guidato dalle specifiche

- **Fonte:** https://github.com/github/spec-kit, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright GitHub, Inc."). API: 152.897 stelle, 13.732 fork, 276 issue aperte, pushed 2026-11-26.
- **Che cosa è:**
  - Una CLI Python (`specify`) più template (constitution, spec, plan, tasks, checklist) e comandi (specify, clarify, plan, tasks, analyze, implement, converge, checklist, constitution).
  - Processi: sviluppo guidato dalle specifiche, correzione di bug e valutazione di idee.
  - Primitive: integrazioni, estensioni (con hook ed eventi di runtime), preset, workflow con overlay e passi, bundle, cataloghi (privati o self-hosted, con opzione air-gapped), un inventario di artefatti e un server MCP.
- **Multipiattaforma:**
  - `src/specify_cli/integrations/` contiene circa 40 integrazioni di agent: claude, codex, copilot, cursor_agent, gemini, opencode, kiro, zed, goose, qwen, windsurf-class e altre.
  - `test.yml` esegue **ubuntu, windows e macos**.
  - Il README è in 4 lingue: EN, zh-CN, ja, ko.
- **Test:** 400 file in `tests/`.
- **Dipendenze:** circa 11 pacchetti Python runtime, tra cui typer, click, rich, pyyaml, pydantic, mcp e lark.
- **Igiene:** SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CODEOWNERS, CHANGELOG.md, `RELEASE-PROCESS.md`, CodeQL, stale bot e workflow di triage agentico (bug-assess, pr-assess).
- **Release:** 250 tag. v1.4.5 (2026-11-25, verificata il 2026-11-29), con intervalli di 2–6 giorni.
- **Governance:** di proprietà di GitHub. Manfred Riem ha fatto 478 commit. **Bus factor 5**, il più sano dell'insieme, con 293 autori umani.
- **Superficie di token:** circa 900 token di descrizione. Misurato.
- **Che cosa Foundry dovrebbe imparare:**
  1. I preset che "enforce organizational or regulatory standards" sono la forma che i pacchetti di giurisdizione e di standard di Foundry potrebbero assumere per gli harness diversi da Claude.
  2. Un processo di release documentato più tag ad alta cadenza.
  3. Una matrice su 3 sistemi operativi.
  4. Cataloghi air-gapped e self-hosted, che gli acquirenti enterprise richiedono.
- **Dove Foundry è avanti:**
  - Gate bloccanti a runtime. I gate di spec-kit sono passi di processo che l'agent esegue.
  - Memoria.
  - Verticali trasversali ai domini: legale, economia, ops, sicurezza.
  - Zero dipendenze.

#### 6.2.7 AGENTS.md e pacchetti di regole Cursor: la baseline dei file di prompt tra gli strumenti

**AGENTS.md**

- **Fonte:** https://github.com/agentsmd/agents.md, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2025 OpenAI"). API: 25.761 stelle, pushed 2026-09-10.
- **Stewardship:** il sito dice di essere "now stewarded by the Agentic AI Foundation under the Linux Foundation".
- **Che cosa è:** una convenzione in Markdown semplice ("a README for agents") più un sito Next.js. Nessun meccanismo, nessun test, nessun workflow CI. 20 commit in 12 mesi, bus factor 2.
- **Perché conta:** è il minimo comune denominatore tra gli strumenti, e superpowers, ECC, wshobson, BMAD e spec-kit distribuiscono tutti un AGENTS.md. Foundry distribuisce CLAUDE.md e nessun AGENTS.md.

**PatrickJS/awesome-cursorrules**

- **Fonte:** https://github.com/PatrickJS/awesome-cursorrules, letto il 2026-11-29.
- **Segnali del repository:** CC0-1.0, dal file LICENSE. API: 41.203 stelle, pushed 2026-05-30, 6 mesi fa, con 65 commit in 12 mesi.
- **Che cosa è:** 257 directory di regole in `rules/`. La CI applica igiene su README, regole e sicurezza del repository tramite script node eseguiti contro una base fidata. Le regole in sé sono solo prompt.

**Che cosa Foundry dovrebbe imparare:** emettere un AGENTS.md (o `foundry export agents-md`) in modo che le convenzioni Foundry di un progetto sopravvivano a un cambio di strumento. Il costo è basso e il guadagno in termini di costo di uscita è grande (sezione 6.7).

**Dove Foundry è avanti:** è una categoria diversa, e Foundry è avanti su tutto tranne semplicità e portata tra gli strumenti.

#### 6.2.8 VoltAgent/awesome-claude-code-subagents: elenco curato di subagent

- **Fonte:** https://github.com/VoltAgent/awesome-claude-code-subagents, letto il 2026-11-29.
- **Segnali del repository:** MIT. API: 26.848 stelle, pushed 2026-11-02.
- **Che cosa è:** circa 161 agent (badge del README) in 176 file Markdown in 10 cartelle di categoria. Distribuisce anche 10 file plugin.json e un marketplace.json.
- **Meccanismi:** solo prompt. L'unico workflow CI è `enforce-plugin-version-bump.yml` e non ci sono test.
- **Igiene:** CONTRIBUTING.md e CLAUDE.md. Nessun SECURITY.md, nessun tag.
- **Governance:** bus factor 2 (Necati Özmen, William Lay), 45 autori.
- **Che cosa Foundry dovrebbe imparare:** un elenco di 161 agent non compete sulla qualità; lasciarlo fuori dal posizionamento. La sua tassonomia di categorie è un utile indice di onboarding.
- **Dove Foundry è avanti:** ogni dimensione tranne il numero grezzo di agent e la dimensione della comunità.

#### 6.2.9 davila7/claude-code-templates: registro di componenti più CLI

- **Fonte:** https://github.com/davila7/claude-code-templates, letto il 2026-11-29.
- **Segnali del repository:** MIT. API: 34.279 stelle, 605 issue aperte, pushed 2026-11-29.
- **Che cosa è:**
  - Una CLI npm `claude-code-templates` (1.33.1 secondo `cli-tool/package.json`; tag v1.33.1 datato 2026-11-09; verificato il 2026-11-29) e il catalogo web aitmpl.com.
  - Componenti in `cli-tool/components/`: 5.809 file di skill, 435 agent, 348 comandi, 95 hook, 161 MCP, 390 mod, 91 impostazioni e 25 voci di sandbox.
- **Meccanismi:**
  - Gli hook sono **voci di catalogo che l'utente sceglie, non attive all'installazione**.
  - 26 workflow, tra cui component-security-validation, scansione skillspector, skill-security-scan, CodeQL, una guardia sui file generati e version-sync.
  - 149 percorsi di file di test. 13 dipendenze npm runtime.
- **Igiene:** SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CODEOWNERS, CHANGELOG.md. 43 tag con cadenza di 1–6 giorni.
- **Governance:** Daniel Ávila ha fatto circa 848 di 1.075 commit umani. **Bus factor 1**, 202 autori.
- **Sponsorizzazioni:** il README elenca i loghi dei programmi: NVIDIA Inception, Claude for Open Source, Vercel OSS, Neon.
- **Che cosa Foundry dovrebbe imparare:**
  1. **Una scansione di sicurezza delle skill contribuite in CI.** L'audit-agent-surface di Foundry è una skill, non un gate CI sui propri asset.
  2. Un catalogo consultabile.
  3. Il programma "Claude for Open Source" è un canale che Foundry non ha perseguito [NON VERIFICATO: idoneità].
- **Dove Foundry è avanti:**
  - Un kernel coerente al posto di un'accozzaglia di componenti.
  - Contratti.
  - Zero dipendenze.
  - Hook attivi di default e collaudati insieme.

#### 6.2.10 Baseline: Claude Code "liscio" più un CLAUDE.md scritto a mano (non fare nulla)

- **Che cosa è:** permessi integrati, un CLAUDE.md scritto dall'utente, eventualmente hook propri dell'utente, più plugin first-party installati a spizzichi da `/plugin > Discover`.
- **Costo in token:** solo ciò che scrive l'utente.
- **Onboarding:** zero passi.
- **Meccanismi:** quello che costruisce l'utente.
- **Perché conta:** è il vero concorrente per la maggior parte degli utenti. Foundry deve battere "CLAUDE.md + superpowers + claude-security" su un esito misurato, non sul numero di asset.
