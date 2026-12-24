---
title: foundry-security
description: "Sicurezza operativa difensiva: la coda degli allarmi, il triage delle vulnerabilità e il permesso scritto per un test di sicurezza attivo."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`foundry-security` è `incubating` e spento di default. Contiene tre cose: la coda degli allarmi, il triage delle
vulnerabilità segnalate e il permesso scritto senza il quale nessun test attivo si prepara. Non contiene strumenti né
skill offensive.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-security@foundry
/plugin enable foundry-security@foundry
```
<!-- gen:enable:end -->

## Smistare gli allarmi

Esegui `/foundry-security:triage-alerts` con gli allarmi che hai salvato o incollato. Ogni allarme finisce come
`true-positive`, `benign-true-positive`, `false-positive`, `duplicate` o `escalated`, con una riga che dice cosa è
stato guardato.

Prima scegli tre limiti sotto `security.alertQueue` nella configurazione del progetto: `maxOpenAgeHours`,
`maxFalsePositives` ed `escalationMaxHours`. Non esiste un valore predefinito. Poi:

```bash
foundry.mjs register check alert-queue
```

| Rilievo | Significato |
|---|---|
| `open-too-long` | nessun esito entro il tuo limite |
| `disposed-without-evidence` | chiuso senza nulla che dica perché |
| `rule-needs-tuning` | la stessa regola è stata un falso positivo più volte del tuo limite, senza una modifica registrata |
| `escalation-incomplete` | manca chi lo ha in carico, cosa è coinvolto, cosa è stato raccolto o cosa non è stato fatto |
| `escalation-unanswered` | inoltrato da più tempo del tuo limite, senza scheda di incidente e non chiuso |

Il controllo esce con 0 se è pulito, 1 con rilievi e 2 quando non può misurare.

## Smistare le vulnerabilità segnalate

Il rapporto di uno scanner o l'avviso di un fornitore elenca molte voci. `/foundry-security:triage-vulnerabilities` mette
ciascuna in uno di tre gruppi: raggiungibile, nessuno lo sa ancora, non raggiungibile. L'ultimo chiede una prova, un
motivo e un giorno in cui guardare di nuovo; se la prova non c'è più o il giorno è passato, la riga conta come "nessuno lo
sa ancora".

Riguarda macchine, pacchetti del sistema operativo e apparati di confine. Le dipendenze del tuo codice spettano
all'agente `supply-chain-guardian` di `foundry-dev`.

Scarichi tu due elenchi pubblici e registri ogni copia, con l'ultimo giorno in cui ti fidi, nel registro
`vulnerability-snapshots`. Nulla viene scaricato al posto tuo:

- [KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog), il catalogo CISA delle vulnerabilità già
  sfruttate, in JSON;
- [EPSS](https://www.first.org/epss/data), la stima di FIRST della probabilità di sfruttamento nei prossimi 30 giorni, in
  CSV, compresso o no.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/triage-vulnerabilities.mjs"
```

| Codice | Significato |
|---|---|
| `0` | ogni riga ha una risposta con una prova, oppure una persona e un giorno per trovarla |
| `1` | rilievi, per esempio `answer-without-evidence`, `nobody-has-it`, `exploited-and-nobody-looked` |
| `2` | non misurabile: nessuna riga, oppure un elenco assente, scaduto, tagliato o illeggibile |

L'ordine segue lo sfruttamento noto, l'esposizione pubblica e la probabilità EPSS. Il punteggio CVSS è scritto con il suo
suffisso (`CVSS-B` quando non ne ha) e non cambia né l'ordine né la gravità: la gravità la scrive una persona, che dice su
che cosa si basa. Con `--json` ottieni anche un `finding.v1` per ogni riga raggiungibile ancora aperta.

## Registrare il permesso per un test attivo

Prima che qualcuno prepari una scansione o un penetration test, esegui `/foundry-security:authorise-security-test`. Copia
il documento firmato nel registro `test-authorisations` e il test previsto in `security-tests`, poi li confronta:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-test-authorisation.mjs" --test test-1
```

| Codice | Significato |
|---|---|
| `0` | il permesso copre questo test. Stampa quando fermarsi e chi chiamare |
| `1` | non coperto, con tutti i motivi |
| `2` | non misurabile: nessun permesso, nessun test previsto, un file illeggibile. Non è un permesso |

Un test è coperto solo se vale tutto questo:

- il permesso è in vigore, la sua finestra non è finita e l'intero test sta dentro la finestra, i giorni e gli orari
  consentiti del luogo;
- il file firmato esiste e ha lo `sha256` registrato;
- l'attività è una di quelle che il documento nomina;
- ogni bersaglio sta dentro qualcosa scritto nel perimetro e non tocca nulla di ciò che ne è escluso;
- sono registrati il responsabile dei sistemi, chi conduce il test e il contatto di emergenza, con la regola che ferma il
  test e, per i sistemi ospitati, che cosa ha detto il fornitore.

I bersagli sono indirizzi, blocchi, nomi di host completi o indirizzi web. Un carattere jolly, un intervallo o un percorso
che si può leggere in due modi viene rifiutato. I nomi non vengono mai risolti: quando un bersaglio è un nome e
un'esclusione è un indirizzo, il controllo ti dice di chiedere al responsabile. L'ora è quella del tuo computer e non c'è
un'opzione per giudicare in un altro momento.

Il controllo parte quando lo chiami tu o la skill. Non ferma un comando che qualcuno scrive senza passare di qui. Non dice
che la firma è autentica, che chi ha firmato ne aveva il diritto o che un test è lecito: il documento lo legge una
persona, e un avvocato quando serve.

Questi registri nominano persone e dicono dove i sistemi sono deboli: tieni `.foundry/registers/` fuori da git, come
spiega [Registri](/foundry/it/reference/registers/).

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|

| Agente | Quando usarlo | Scrive |
|---|---|---|
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `authorise-security-test` | `/foundry-security:authorise-security-test` (nessun argomento) | `/foundry-security:authorise-security-test` |
| `triage-alerts` | `/foundry-security:triage-alerts` (nessun argomento) | `/foundry-security:triage-alerts` |
| `triage-vulnerabilities` | `/foundry-security:triage-vulnerabilities` (nessun argomento) | `/foundry-security:triage-vulnerabilities` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `authorise-security-test` | Use before anybody prepares a scan, a penetration test or any test that touches a running system, and when someone asks "may we test this". Without a covered test it stops. It prepares no test, runs none and contacts nothing. Not for reviewing source code or saved files, which need no permission. | signed document, planned test -> test-authorisations and security-tests registers, covered or not with reasons |
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |
| `triage-vulnerabilities` | Use when a scanner report, a provider notice or an advisory arrives and nobody can tell which entries matter. It scans nothing, downloads nothing and changes no machine. Not for dependencies of your own code, which foundry-dev's supply-chain-guardian triages. | saved vulnerability report, saved KEV and EPSS lists -> vulnerabilities register, three groups, finding.v1 for what can be reached |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `authorise-security-test` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |
| `triage-alerts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |
| `triage-vulnerabilities` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Mai

Non afferma mai che un sistema è sicuro, sorvegliato o non compromesso. Un controllo pulito non dice che un esito è
corretto né che ogni allarme è arrivato in coda. Non scansiona, non prova e non contatta nessuna macchina, e non scrive
né firma mai un permesso.

Non ci sono ancora: un blocco che ferma un comando offensivo fuori da un permesso scritto, gli orologi degli incidenti e la
conservazione delle prove, le regole di rilevamento, il piano del programma di sicurezza, il controllo della postura cloud, le schede di caccia e
delle esercitazioni, il ciclo purple e l'inventario crittografico.
