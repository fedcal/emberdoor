---
title: emberdoor-infra
description: "Backup che contano solo dopo un ripristino provato, e cosa manca su un server Linux, letto da output salvati da una persona."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`emberdoor-infra` è `incubating` e spento di default. Non si collega mai a un server. Una persona esegue i comandi sulle proprie
macchine e riporta l'output.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-infra@emberdoor
/plugin enable emberdoor-infra@emberdoor
```
<!-- gen:enable:end -->

## Dimostrare i backup

Esegui `/emberdoor-infra:prove-backups`. Tiene una riga per ogni backup in `.emberdoor/registers/backups.json`. Prima scegli
quanto possono essere vecchi un ripristino e l'ultima copia: `maxRestoreAgeDays` e `maxCopyAgeDays` sotto `infra.backups`
nella configurazione del progetto. Non esistono valori predefiniti. Poi:

```bash
emberdoor.mjs register check backups
```

| Rilievo | Significato |
|---|---|
| `never-restored` | nessuno ha mai provato a ripristinarlo. Un job che dice di essere riuscito non cambia nulla |
| `restore-too-old` | l'ultimo ripristino è più vecchio del tuo limite |
| `restore-failed`, `restore-not-looked-at` | il ripristino è fallito, oppure è partito e nessuno ha confrontato i dati |
| `restore-without-record` | una data senza un nome, un luogo, una durata o un file che la sostenga |
| `job-log-is-not-a-restore`, `job-log-is-not-an-alert` | il log indicato in `jobRecord`, o una sua copia, è stato dato come prova. Un log che la riga non indica non può essere riconosciuto |
| `copy-too-old` | l'ultima copia è più vecchia del tuo limite |
| `no-protected-copy`, `protection-not-explained` | chi controlla il sistema può cancellare la copia, o nessuno dice perché non può |
| `alert-never-proven` | nessuno ha mostrato che il messaggio di un errore arriva a una persona |
| `directory-without-a-plan` | Active Directory o un servizio simile, senza un piano per la perdita di tutte le repliche insieme |

Il controllo esce con 0 se è pulito, 1 con rilievi e 2 quando non può misurare: nessun registro, nessun limite scelto, oppure
nessuna riga e nessun motivo. Un registro senza righe e con un `emptyBecause` scritto dà 0: registra che non c'è nulla da
salvare, e nessuno lo verifica. Un backup che nessuno ha provato a ripristinare non dà mai 0.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## Vedere cosa manca su un server Linux

Esegui `/emberdoor-infra:audit-linux-host`. Ti mostra `collect-host.sh`, un breve script da leggere e poi eseguire su un server
Ubuntu o Debian. Lo script non cambia nessuna impostazione e scrive una cartella:

```bash
sudo sh collect-host.sh host-export
```

Riporta la cartella, aggiungi i tuoi file compose in `host-export/compose/` togliendo ogni password e token, e la skill la
controlla. Tieni la cartella fuori da git: aggiungi `host-export/` al tuo file di esclusione.

| Regola | Che cosa chiede |
|---|---|
| `ssh-password-login` | la password è rifiutata, nelle impostazioni che SSH usa davvero? Un file `50-cloud-init.conf` può annullare quello principale |
| `ssh-root-login`, `ssh-empty-passwords` | root entra solo con una chiave, e le password vuote sono rifiutate? |
| `firewall-on`, `firewall-closed-by-default` | ufw è attivo, e chiude ciò che nessuna regola nomina? |
| `firewall-lets-ssh-in` | ufw fa entrare la porta che SSH usa? Se ufw è spento: accenderlo ti chiuderebbe fuori? |
| `docker-behind-the-firewall` | Docker pubblica una porta che ufw non può chiudere? |
| `security-updates-automatic` | gli aggiornamenti di sicurezza sono installati, accesi e letti dall'archivio giusto? |
| `reboot-pending` | un aggiornamento aspetta un riavvio? |

Ogni rilievo dà il motivo, la pagina su cui si basa e il giorno in cui è stata letta. Il controllo esce con 0, 1 o 2 come
l'altro. Una regola è `kept` solo quando ciò su cui si basa è stato letto per intero. Un output che manca, è fallito, è stato tagliato o
è di un altro tipo dà 2, come qualsiasi cosa nella raccolta che `collect-host.sh` non crea, una regola ufw illeggibile, una cartella compose che contiene altro oltre a file `.yml` e `.yaml`, o una raccolta oltre i limiti
di dimensione (2.000 byte per riga, 256 KiB per file, 1 MiB in tutto). Senza un `sshd -T` intero i file SSH danno ancora rilievi,
e la risposta è 2. Una regola ufw che fa entrare SSH solo da un indirizzo o su un'interfaccia viene mostrata, e dà 2: il controllo
non sa da dove ti colleghi.

### Accettare una porta che deve essere pubblica

La porta 443 di un negozio online è aperta apposta. Registra la decisione in `.emberdoor/registers/public-ports.json` ed esegui il
controllo nello stesso progetto:

```json
{
  "register": "public-ports",
  "rows": [
    {
      "id": "shop-https",
      "host": "shop-1",
      "containers": ["shop-web-1", "web"],
      "port": "443",
      "decidedBy": "Ada Example",
      "reason": "Il negozio è un sito pubblico",
      "expiresOn": "2027-06-30"
    }
  ]
}
```

`host` è il nome che il controllo stampa. `containers` contiene il container e il suo servizio compose. La porta compare allora
come accettata, con la persona, il motivo e il giorno. Quando il giorno è passato, o mancano la persona, il motivo o il giorno, la
porta torna a essere un rilievo. `emberdoor.mjs register check public-ports` dice quali righe non valgono più.

## Correggere senza perdere l'accesso

Le correzioni sono comandi da eseguire tu. Ognuna ha una **via di ritorno**. Quelle che cambiano gli accessi SSH, il
comportamento predefinito del firewall o lo accendono usano un annullamento a tempo: dopo dieci minuti toglie il file aggiunto
dalla modifica, oppure spegne ufw, anche se prima era acceso. Consentire la porta SSH e rifiutare le password vuote non ne hanno.
Prima di iniziare apri la console del tuo fornitore. Se non ne hai una, non cambiare SSH o il firewall da lontano.

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-linux-host` | `/emberdoor-infra:audit-linux-host [export folder]` | `/emberdoor-infra:audit-linux-host host-export` |
| `audit-windows-policy` | `/emberdoor-infra:audit-windows-policy [export folder]` | `/emberdoor-infra:audit-windows-policy exports/srv-files-01` |
| `prepare-first-boot` | `/emberdoor-infra:prepare-first-boot` (nessun argomento) | `/emberdoor-infra:prepare-first-boot` |
| `prove-backups` | `/emberdoor-infra:prove-backups [system]` | `/emberdoor-infra:prove-backups "orders database"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-linux-host` | Use before a server goes live, after changing SSH or the firewall, or when nobody knows how a server was set up. It never connects to a host. Not for Windows Server, Kubernetes or Terraform environments. | output saved on the host -> missing rules with source, date and fix |
| `audit-windows-policy` | Use before a Windows server goes live, after a change of Group Policy, or when nobody knows how a server was set up. It reads four saved files and never connects to a server. Not for Linux hosts, which audit-linux-host reads, and not for Entra ID or cloud settings. | four files saved on the server, the project's own policy -> settings that differ, legacy LAPS |
| `prepare-first-boot` | Use when renting a single VPS or writing its user data. It reads a file, creates no server and connects to nothing. Not for a server that already runs, which audit-linux-host reads, and not for environments of several machines, which emberdoor-ops provisions with Terraform or OpenTofu. | questions about one new server -> cloud-init user data, checked before use |
| `prove-backups` | Use when someone says "we have backups", before a risky migration or upgrade, when a customer or an auditor asks for restore evidence, or when the last restore is old. The log of the backup job, named in jobRecord of the same row, is never accepted as proof. It runs no backup and no restore. Not for recovery objectives of a whole business (emberdoor-risk plan-continuity). | restore records + the owner's answers -> .emberdoor/registers/backups.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-linux-host` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`; Strumenti vietati: `mcp__*` |  | no |
| `audit-windows-policy` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-first-boot` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob` |  | no |
| `prove-backups` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Il controllo del server e le correzioni sono stati provati solo su output inventati, mai su un server vero. Prova le
  correzioni su una macchina che puoi perdere.
- Un servizio Swarm può non mostrare porte pubblicate in `docker ps`: lo dice il suo file compose.
- Legge ufw. Non legge le regole nftables, il firewall del fornitore, le regole nelle catene di Docker né una porta SSH
  impostata in un socket di systemd.
- Nessun blocco in scrittura protegge `public-ports.json`: un agente che può modificare i file può scriverci una riga, quindi leggi le righe prima di fidarti di una porta accettata.
- Un container con `network_mode: host` non pubblica porte nel senso di Docker: ufw vale anche per lui, e questo controllo non lo elenca.
- Le regole `job-log` confrontano una registrazione solo con il `jobRecord` della stessa riga. Un solo file indicato come prova del ripristino e dell'avviso, o una registrazione fatta di una riga vuota, non vengono riconosciuti.
- `firewall-lets-ssh-in` risponde per IPv4 e dice cosa ha visto per IPv6. Una riga di ufw in una forma che il controllo non conosce lascia senza misura entrambe le domande sul firewall.
- `firewall-closed-by-default` significa che nessuna regola apre tutte le porte a chiunque. Regole che ne aprono tutte tranne una lo superano comunque.
- Un agente in una sottocartella di `.claude/agents`, o con un `name:` diverso dal nome del file, non viene riconosciuto come agente, quindi il suo nome può accettare una porta.
- Con ufw spento, `ufw show added` non dice quando una regola vale per una sola famiglia di indirizzi, quindi la risposta per IPv4 o IPv6 può essere sbagliata.
- Una porta accettata è una decisione che qualcuno ha scritto. Non dice che la porta è sicura. Due server con lo stesso nome
  condividono le porte accettate.
- Una risposta pulita riguarda queste nove regole nel giorno della raccolta. Non dice che il server è sicuro.
- Un controllo pulito dei backup dice che le registrazioni ci sono, non che sono vere.

Altri due controlli leggono solo file. `/emberdoor-infra:prepare-first-boot` parte da un file di primo avvio per un server a noleggio e
controlla l'ordine dei passi. `/emberdoor-infra:audit-windows-policy` confronta i criteri salvati di un server Windows con il tuo elenco, e
trova il vecchio LAPS. Nessun server è ancora stato avviato con quel file e nessun export reale di Windows è stato letto. Un
passo del primo avvio che avvia un servizio con `systemctl` passa anche quando nessun file definisce quel servizio: può venire solo da un
pacchetto, e che cosa fa non è controllato.

Non ci sono ancora il resto di Active Directory e un agente di ruolo.
