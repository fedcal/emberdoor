---
title: Aggiornare Foundry
description: "Come ricevere una nuova release di Foundry, attivare l'aggiornamento automatico, fissare il marketplace a un tag e cosa significano i tag per plugin."
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Foundry è un marketplace Claude Code ospitato in git. Pubblicare una release significa spingerla su
`fedcal/foundry`; non esiste un caricamento separato. Che cosa ti arriva, e quando, lo decidi tu.
Ogni comando qui sotto viene dalla documentazione ufficiale di Claude Code
([publish](https://code.claude.com/docs/en/plugins/publish),
[host a marketplace](https://code.claude.com/docs/en/plugins/host-marketplace),
[plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies); consultate il 2026-12-07).
I comandi di aggiunta, installazione ed elenco sono stati eseguiti anche sul tag 0.2.9 con Claude
Code 2.1.332, in una directory di configurazione vuota.

## Aggiungere e installare

```bash
claude plugin marketplace add fedcal/foundry
claude plugin install foundry-core@foundry
claude plugin install foundry-dev@foundry     # facoltativo; ogni verticale va abilitato, vedi Installare Foundry
```

Gli stessi comandi si digitano in sessione come `/plugin marketplace add fedcal/foundry` e
`/plugin install foundry-core@foundry`. Che cosa installare e abilitare è in
[Installare Foundry](/foundry/it/start/installation/).

## Aggiornare

L'aggiornamento non è automatico. Dalla shell:

```bash
claude plugin update foundry-core@foundry
claude plugin update foundry-dev@foundry     # un comando per ogni plugin installato
```

Claude Code installa una nuova copia **solo se è cambiata la `version` nel `plugin.json`** di quel
plugin. Foundry porta tutti e quattordici i plugin al numero di release a ogni release, quindi ogni
plugin installato ha una versione nuova dopo ciascuna. Se il comando risponde
`... is already at the latest version`, la versione più recente ce l'hai già.

Non esiste un comando che aggiorni tutti i plugin in un colpo solo. Per aggiornare tutto ciò che hai
installato dal marketplace, apri `/plugin`, vai alla scheda **Marketplaces**, seleziona `foundry` e
scegli **Update marketplace**. In alternativa `/plugin marketplace update foundry` aggiorna soltanto
l'elenco, in sessione. Riavvia Claude Code oppure esegui `/reload-plugins` per caricare la nuova versione.

## Attivare l'aggiornamento automatico

L'aggiornamento automatico è **disattivato di default per i marketplace di terze parti**, e Foundry è
uno di questi. Il file del marketplace non ha un campo per attivarlo: lo attivi tu.

1. In sessione, esegui `/plugin` e apri la scheda **Marketplaces**.
2. Seleziona `foundry`.
3. Attiva l'aggiornamento automatico.

Da quel momento, dopo l'avvio di una sessione Claude Code aggiorna l'elenco del marketplace e i
plugin che ne hai installato, e te lo segnala con `Plugin updated: <name> · Run /reload-plugins to apply`.
Un amministratore può invece impostare `"autoUpdate": true` sulla voce `extraKnownMarketplaces` del
marketplace nelle impostazioni gestite. Vedi
[Keep plugins updated](https://code.claude.com/docs/en/plugins/discover-plugins#keep-plugins-updated)
e [Turn on auto-update](https://code.claude.com/docs/en/plugins/host-marketplace#turn-on-auto-update).

Rifletti prima di attivarlo per uno strumento i cui hook bloccano le chiamate agli strumenti: una
release può cambiare ciò che viene bloccato. Il [changelog](/foundry/it/project/changelog/) dice che
cosa ha cambiato ciascuna release.

## Fissare il marketplace a una release

Aggiungi `#<ref>` alla sorgente del marketplace per fissarlo a un branch o a un tag:

```bash
claude plugin marketplace add fedcal/foundry#v0.3.4
```

Leggi allora il catalogo com'era a quel tag e installi le versioni che elenca. È ciò che fa il
workflow di release di Foundry dopo ogni release, in una directory di configurazione vuota, per
dimostrare che il tag si installa. Per cambiare il riferimento, rimuovi il marketplace con
`claude plugin marketplace remove foundry` e aggiungilo di nuovo con il nuovo ref.

## A che cosa servono i tag per plugin

Ogni plugin tranne il kernel dichiara la dipendenza dal kernel con un intervallo di versione:
`foundry-core` `^0.3.0`. Claude Code risolve un intervallo confrontandolo con i tag git chiamati
`<nome-plugin>--v<versione>` nel repository che ospita il plugin. I plugin di Foundry usano sorgenti
con percorso relativo, quindi quei tag stanno in `fedcal/foundry`, accanto al tag di release `vX.Y.Z`:

| Tag | Significato |
|---|---|
| `vX.Y.Z` | La release dell'intero repository. È l'identità di una release; non si sposta mai. |
| `foundry-core--vX.Y.Z` (e uno per plugin, quattordici in tutto) | Lo stesso commit, con un nome che un intervallo di dipendenza può trovare. |

Che cosa dice la documentazione che succede, e perché i tag contano:

- Con un tag corrispondente, l'installazione risolve l'intervallo sul **tag più alto che corrisponde**,
  per esempio l'ultimo `foundry-core--v0.3.*`.
- Senza un tag corrispondente e con una sorgente a percorso relativo, l'installazione ricade sulla
  copia corrente del marketplace e controlla l'intervallo al caricamento. Se quella copia è fuori
  intervallo, il plugin dipendente resta disabilitato e `claude plugin list` mostra
  `Requires "foundry-core@foundry" ...`.
- `claude plugin list` mostra una dipendenza risolta da tag con un suffisso di 12 caratteri del commit
  sulla versione, come `2.1.0-8713c5b11005`.

I tag esistono dalla release 0.2.9 in poi, creati dal workflow di release (vedi
[Processo di release](/foundry/it/project/releasing/)); quelli della 0.2.9 sono stati creati a mano
dopo la release. Le release precedenti alla 0.2.9 non hanno tag per plugin e ricadono quindi nel secondo caso.

**Quando cambia il minore, aggiorna insieme il kernel e le verticali.** La numerazione riparte dopo
la patch 10 (`0.2.10`, poi `0.3.0`) e ogni intervallo viene riscritto a ogni minore: una verticale
che dichiara ancora `^0.2.0` non accetta il kernel `0.3.0`, e viceversa. Aggiorna in un colpo solo
tutti i plugin Foundry installati (`claude plugin marketplace update foundry`, poi
`claude plugin update` per ciascun plugin); aggiornare solo il kernel lascia le verticali disabilitate
con `Requires "foundry-core@foundry"`, e la correzione è aggiornarle.

Per verificare che cosa hai:

```bash
claude plugin list
git ls-remote --tags https://github.com/fedcal/foundry.git 'foundry-core--v*'
```

## Riparare o rimuovere un'installazione locale

Vale solo per le installazioni fatte con `node scripts/install.mjs --mode local`, che copiano file in `.claude/` e li registrano, con il loro sha256, in `.foundry/install-state.json`. Un'installazione da marketplace non copia file. `foundry repair` e `foundry uninstall` agiscono su quel registro e su nient'altro. Entrambi sono una prova a secco se non passi `--apply`. Per i verbi e i codici di uscita vedi [`foundry uninstall` e `foundry repair`](/foundry/it/reference/cli/#foundry-uninstall-e-foundry-repair).

Precondizione per `foundry uninstall --apply`: imposta `"enforcement": "off"` e `"lateralStrike": "off"` in ogni `.foundry/config.json` che governa il progetto, nel tuo editor. Il comando rifiuta finché un gate è ancora attivo e nessun flag lo aggira. `repair --apply` non ha questa precondizione: ripristina i file cancellati e non sovrascrive mai uno modificato (`drift`).

La cattura qui sotto gira su un progetto temporaneo installato con `--mode local --plugins foundry-core`. Tra il primo e il secondo `repair` un file di skill viene cancellato e un altro modificato. `foundry` sta per `node /path/to/plugins/foundry-core/bin/foundry.mjs`.

<!-- gen:repair -->
```text
$ foundry repair
Foundry repair (dry run: nothing is changed; pass --apply to act), 16 recorded file(s), mode local
  Install matches its record.
$ echo $?
0

$ foundry repair
Foundry repair (dry run: nothing is changed; pass --apply to act), 16 recorded file(s), mode local
  restore .claude/skills/foundry-init/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.
$ echo $?
1

$ foundry repair --apply
Foundry repair (apply), 16 recorded file(s), mode local
  restore .claude/skills/foundry-init/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.
Restored 1 file(s).
$ echo $?
1

$ foundry uninstall
Foundry uninstall (dry run: nothing is changed; pass --apply to act), 16 recorded file(s), mode local
  remove .claude/agents/context-broker.md
  remove .claude/agents/foundry-orchestrator.md
  remove .claude/agents/memory-curator.md
  remove .claude/agents/runbook-author.md
  remove .claude/skills/audit-agent-surface/references/hardening.md
  remove .claude/skills/audit-agent-surface/references/threat-model.md
  remove .claude/skills/audit-agent-surface/SKILL.md
  remove .claude/skills/contracts/SKILL.md
  remove .claude/skills/diagnose-session/SKILL.md
  remove .claude/skills/foundry-init/SKILL.md
  remove .claude/skills/handoff/SKILL.md
  remove .claude/skills/memory/SKILL.md
  remove .claude/skills/orchestrate/references/playbook-format.md
  remove .claude/skills/orchestrate/SKILL.md
  remove .claude/skills/token-budget/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  edit settings.json: remove SessionStart hook
  edit settings.json: remove UserPromptSubmit hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreSkillShellCommand hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove SubagentStart hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove Stop hook
  edit settings.json: remove PreCompact hook
  edit settings.json: remove SessionEnd hook
  edit settings.json: remove PostModelSwitch hook
  edit settings.json: remove PermissionDenied hook
  edit .mcp.json: remove server "foundry"
  note: drift means modified since install, so kept; review it and delete it yourself.
Left in place:
  - CLAUDE.md: the "## Foundry" section (yours to edit)
  - .foundry/ project state (memory, runbooks, config): your data, never removed
$ echo $?
1

$ foundry uninstall --apply
Refusing `foundry uninstall --apply`: it would switch off Foundry gates that are still on:
  - .foundry/config.json: enforcement is "gate"
Set "enforcement": "off" (and "lateralStrike": "off") in each of those config.json files yourself,
in your editor, then run `foundry uninstall --apply` again. `foundry uninstall` alone shows what it would remove.
$ echo $?
1
```
<!-- /gen:repair -->

Nota: `repair --apply` esce con `1` dopo aver ripristinato il file cancellato, perché il file modificato resta `drift`. Il codice `0` significa che l'installazione corrisponde al registro.

## Quando un aggiornamento non arriva

| Sintomo | Causa | Che fare |
|---|---|---|
| `already at the latest version` ma il repository ha una release più recente | Il marketplace è fissato a un tag con `#ref` | Aggiungilo di nuovo con il ref più recente, o senza ref per seguire il branch predefinito |
| La versione non cambia dopo un aggiornamento | Il plugin si carica sul posto da un marketplace con percorso locale; `version` non lo governa | Usa la sorgente git `fedcal/foundry` |
| L'installazione di un verticale fallisce o resta disabilitata con `Requires "foundry-core@foundry"` | La versione del kernel è fuori dall'intervallo `^0.3.0` | Aggiorna `foundry-core` alla stessa release |
| Il clone fallisce via SSH | Nessuna chiave SSH di GitHub | Imposta `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` |
