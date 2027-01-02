---
title: Aggiornare Emberdoor
description: "Come ricevere una nuova release di Emberdoor, attivare l'aggiornamento automatico, fissare il marketplace a un tag e cosa significano i tag per plugin."
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Emberdoor è un marketplace Claude Code ospitato in git. Pubblicare una release significa spingerla su
`fedcal/emberdoor`; non esiste un caricamento separato. Che cosa ti arriva, e quando, lo decidi tu.
Ogni comando qui sotto viene dalla documentazione ufficiale di Claude Code
([publish](https://code.claude.com/docs/en/plugins/publish),
[host a marketplace](https://code.claude.com/docs/en/plugins/host-marketplace),
[plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies); consultate il 2026-12-07).
I comandi di aggiunta, installazione ed elenco sono stati eseguiti anche sul tag 0.2.9 con Claude
Code 2.1.332, in una directory di configurazione vuota.

## Aggiungere e installare

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
claude plugin install emberdoor-dev@emberdoor     # facoltativo; ogni verticale va abilitato, vedi Installare Emberdoor
```

Gli stessi comandi si digitano in sessione come `/plugin marketplace add fedcal/emberdoor` e
`/plugin install emberdoor-core@emberdoor`. Che cosa installare e abilitare è in
[Installare Emberdoor](/it/start/installation/).

## Aggiornare

Se hai aggiunto il marketplace quando il progetto si chiamava Foundry, scrivi `foundry` dove questi comandi dicono `emberdoor` dopo `@` o dopo `marketplace update` ([perché](/it/start/upgrade/)).

L'aggiornamento non è automatico. Dalla shell:

```bash
claude plugin update emberdoor-core@emberdoor
claude plugin update emberdoor-dev@emberdoor     # un comando per ogni plugin installato
```

Claude Code installa una nuova copia **solo se è cambiata la `version` nel `plugin.json`** di quel
plugin. Emberdoor porta tutti i 35 plugin al numero di release a ogni release, quindi ogni
plugin installato ha una versione nuova dopo ciascuna. Se il comando risponde
`... is already at the latest version`, la versione più recente ce l'hai già.

Non esiste un comando che aggiorni tutti i plugin in un colpo solo. Per aggiornare tutto ciò che hai
installato dal marketplace, apri `/plugin`, vai alla scheda **Marketplaces**, seleziona `emberdoor` e
scegli **Update marketplace**. In alternativa `/plugin marketplace update emberdoor` aggiorna soltanto
l'elenco, in sessione. Riavvia Claude Code oppure esegui `/reload-plugins` per caricare la nuova versione.

## Attivare l'aggiornamento automatico

L'aggiornamento automatico è **disattivato di default per i marketplace di terze parti**, e Emberdoor è
uno di questi. Il file del marketplace non ha un campo per attivarlo: lo attivi tu.

1. In sessione, esegui `/plugin` e apri la scheda **Marketplaces**.
2. Seleziona `emberdoor`.
3. Attiva l'aggiornamento automatico.

Da quel momento, dopo l'avvio di una sessione Claude Code aggiorna l'elenco del marketplace e i
plugin che ne hai installato, e te lo segnala con `Plugin updated: <name> · Run /reload-plugins to apply`.
Un amministratore può invece impostare `"autoUpdate": true` sulla voce `extraKnownMarketplaces` del
marketplace nelle impostazioni gestite. Vedi
[Keep plugins updated](https://code.claude.com/docs/en/plugins/discover-plugins#keep-plugins-updated)
e [Turn on auto-update](https://code.claude.com/docs/en/plugins/host-marketplace#turn-on-auto-update).

Rifletti prima di attivarlo per uno strumento i cui hook bloccano le chiamate agli strumenti: una
release può cambiare ciò che viene bloccato. Il [changelog](/it/project/changelog/) dice che
cosa ha cambiato ciascuna release.

## Fissare il marketplace a una release

Aggiungi `#<ref>` alla sorgente del marketplace per fissarlo a un branch o a un tag:

```bash
claude plugin marketplace add fedcal/emberdoor#v0.4.2
```

Leggi allora il catalogo com'era a quel tag e installi le versioni che elenca. È ciò che fa il
workflow di release di Emberdoor dopo ogni release, in una directory di configurazione vuota, per
dimostrare che il tag si installa. Per cambiare il riferimento, rimuovi il marketplace con
`claude plugin marketplace remove emberdoor` e aggiungilo di nuovo con il nuovo ref.

## A che cosa servono i tag per plugin

Ogni plugin tranne il kernel dichiara la dipendenza dal kernel con un intervallo di versione:
`emberdoor-core` `^0.4.0`. Claude Code risolve un intervallo confrontandolo con i tag git chiamati
`<nome-plugin>--v<versione>` nel repository che ospita il plugin. I plugin di Emberdoor usano sorgenti
con percorso relativo, quindi quei tag stanno in `fedcal/emberdoor`, accanto al tag di release `vX.Y.Z`:

| Tag | Significato |
|---|---|
| `vX.Y.Z` | La release dell'intero repository. È l'identità di una release; non si sposta mai. |
| `emberdoor-core--vX.Y.Z` (e uno per ciascuno dei 35 plugin) | Lo stesso commit, con un nome che un intervallo di dipendenza può trovare. |

Che cosa dice la documentazione che succede, e perché i tag contano:

- Con un tag corrispondente, l'installazione risolve l'intervallo sul **tag più alto che corrisponde**,
  per esempio l'ultimo `emberdoor-core--v0.3.*`.
- Senza un tag corrispondente e con una sorgente a percorso relativo, l'installazione ricade sulla
  copia corrente del marketplace e controlla l'intervallo al caricamento. Se quella copia è fuori
  intervallo, il plugin dipendente resta disabilitato e `claude plugin list` mostra
  `Requires "emberdoor-core@emberdoor" ...`.
- `claude plugin list` mostra una dipendenza risolta da tag con un suffisso di 12 caratteri del commit
  sulla versione, come `2.1.0-8713c5b11005`.

I tag esistono dalla release 0.2.9 in poi (con i nomi attuali dalla 0.3.5), creati dal workflow di release (vedi
[Processo di release](/it/project/releasing/)); quelli della 0.2.9 sono stati creati a mano
dopo la release. Le release precedenti alla 0.2.9 non hanno tag per plugin e ricadono quindi nel secondo caso.

**Quando cambia il minore, aggiorna insieme il kernel e le verticali.** La numerazione riparte dopo
la patch 10 (`0.2.10`, poi `0.3.0`) e ogni intervallo viene riscritto a ogni minore: una verticale
che dichiara ancora `^0.2.0` non accetta il kernel `0.3.0`, e viceversa. Aggiorna in un colpo solo
tutti i plugin Emberdoor installati (`claude plugin marketplace update emberdoor`, poi
`claude plugin update` per ciascun plugin); aggiornare solo il kernel lascia le verticali disabilitate
con `Requires "emberdoor-core@emberdoor"`, e la correzione è aggiornarle.

Per verificare che cosa hai:

```bash
claude plugin list
git ls-remote --tags https://github.com/fedcal/emberdoor.git 'emberdoor-core--v*'
```

## Riparare o rimuovere un'installazione locale

Vale solo per le installazioni fatte con `node scripts/install.mjs --mode local`, che copiano file in `.claude/` e li registrano, con il loro sha256, in `.emberdoor/install-state.json`. Un'installazione da marketplace non copia file. `emberdoor repair` e `emberdoor uninstall` agiscono su quel registro e su nient'altro. Entrambi sono una prova a secco se non passi `--apply`. Per i verbi e i codici di uscita vedi [`emberdoor uninstall` e `emberdoor repair`](/it/reference/cli/#emberdoor-uninstall-e-emberdoor-repair).

Precondizione per `emberdoor uninstall --apply`: imposta `"enforcement": "off"` e `"lateralStrike": "off"` in ogni `.emberdoor/config.json` che governa il progetto, nel tuo editor. Il comando rifiuta finché un gate è ancora attivo e nessun flag lo aggira. `repair --apply` non ha questa precondizione: ripristina i file cancellati e non sovrascrive mai uno modificato (`drift`).

La cattura qui sotto gira su un progetto temporaneo installato con `--mode local --plugins emberdoor-core`. Tra il primo e il secondo `repair` un file di skill viene cancellato e un altro modificato. `emberdoor` sta per `node /path/to/plugins/emberdoor-core/bin/emberdoor.mjs`.

<!-- gen:repair -->
```text
$ emberdoor repair
Emberdoor repair (dry run: nothing is changed; pass --apply to act), 28 recorded file(s), mode local
  Install matches its record.
$ echo $?
0

$ emberdoor repair
Emberdoor repair (dry run: nothing is changed; pass --apply to act), 28 recorded file(s), mode local
  restore .claude/skills/emberdoor-init/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.
$ echo $?
1

$ emberdoor repair --apply
Emberdoor repair (apply), 28 recorded file(s), mode local
  restore .claude/skills/emberdoor-init/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.
Restored 1 file(s).
$ echo $?
1

$ emberdoor uninstall
Emberdoor uninstall (dry run: nothing is changed; pass --apply to act), 28 recorded file(s), mode local
  remove .claude/agents/context-broker.md
  remove .claude/agents/emberdoor-orchestrator.md
  remove .claude/agents/memory-curator.md
  remove .claude/agents/runbook-author.md
  remove .claude/skills/analyse-task/references/cases.json
  remove .claude/skills/analyse-task/references/the-document.md
  remove .claude/skills/analyse-task/scripts/begin.mjs
  remove .claude/skills/analyse-task/scripts/check.mjs
  remove .claude/skills/analyse-task/scripts/measure.mjs
  remove .claude/skills/analyse-task/SKILL.md
  remove .claude/skills/audit-agent-surface/references/hardening.md
  remove .claude/skills/audit-agent-surface/references/threat-model.md
  remove .claude/skills/audit-agent-surface/SKILL.md
  remove .claude/skills/contracts/SKILL.md
  remove .claude/skills/develop-task/scripts/approved.mjs
  remove .claude/skills/develop-task/scripts/proofs.mjs
  remove .claude/skills/develop-task/scripts/start.mjs
  remove .claude/skills/develop-task/scripts/stored.mjs
  remove .claude/skills/develop-task/SKILL.md
  remove .claude/skills/diagnose-session/SKILL.md
  remove .claude/skills/emberdoor-init/SKILL.md
  remove .claude/skills/handoff/SKILL.md
  remove .claude/skills/memory/SKILL.md
  remove .claude/skills/orchestrate/references/playbook-format.md
  remove .claude/skills/orchestrate/SKILL.md
  remove .claude/skills/request-sign-off/SKILL.md
  remove .claude/skills/token-budget/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  edit settings.json: remove SessionStart hook
  edit settings.json: remove SessionStart hook
  edit settings.json: remove UserPromptSubmit hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreSkillShellCommand hook
  edit settings.json: remove PreSkillShellCommand hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUseFailure hook
  edit settings.json: remove SubagentStart hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove Stop hook
  edit settings.json: remove PreCompact hook
  edit settings.json: remove SessionEnd hook
  edit settings.json: remove PostModelSwitch hook
  edit settings.json: remove PermissionDenied hook
  edit .mcp.json: remove server "emberdoor"
  note: drift means modified since install, so kept; review it and delete it yourself.
Left in place:
  - CLAUDE.md: the "## Emberdoor" section (yours to edit)
  - .emberdoor/ project state (memory, runbooks, config): your data, never removed
$ echo $?
1

$ emberdoor uninstall --apply
Refusing `emberdoor uninstall --apply`: it would switch off Emberdoor gates that are still on:
  - .emberdoor/config.json: enforcement is "gate"
Set "enforcement": "off" (and "lateralStrike": "off") in each of those config.json files yourself,
in your editor, then run `emberdoor uninstall --apply` again. `emberdoor uninstall` alone shows what it would remove.
$ echo $?
1
```
<!-- /gen:repair -->

Nota: `repair --apply` esce con `1` dopo aver ripristinato il file cancellato, perché il file modificato resta `drift`. Il codice `0` significa che l'installazione corrisponde al registro.

## Quando un aggiornamento non arriva

| Sintomo | Causa | Che fare |
|---|---|---|
| `already at the latest version` ma il repository ha una release più recente | Il marketplace è fissato a un tag con `#ref` | Aggiungilo di nuovo con il ref più recente, o senza ref per seguire il branch predefinito |
| La versione non cambia dopo un aggiornamento | Il plugin si carica sul posto da un marketplace con percorso locale; `version` non lo governa | Usa la sorgente git `fedcal/emberdoor` |
| L'installazione di un verticale fallisce o resta disabilitata con `Requires "emberdoor-core@emberdoor"` | La versione del kernel è fuori dall'intervallo `^0.4.0` | Aggiorna `emberdoor-core` alla stessa release |
| Il clone fallisce via SSH | Nessuna chiave SSH di GitHub | Imposta `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` |
