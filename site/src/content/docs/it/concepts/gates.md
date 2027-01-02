---
title: Gate
description: "Come decidono i gate di Emberdoor (deny, ask, block), cosa cambia a ogni livello di enforcement, come scadono gli override e dove sta la pagina di ogni gate."
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Un gate è un hook che ispeziona un'azione e restituisce una decisione. Ogni gate bloccante nomina la regola scattata e cosa fare invece, perché un blocco senza via d'uscita è solo un ostacolo. I dettagli di ogni gate (evento dell'hook, messaggio esatto, id di override, cosa non intercetta) stanno in [una pagina di riferimento per gate](/it/reference/gates/); questa pagina spiega come si compongono.

## I gate

| Gate | Evento dell'hook | Decisione | Pagina |
|---|---|---|---|
| Nove regole Bash: `emberdoor-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite` | `PreToolUse` su `Bash` e `PowerShell`; `PreSkillShellCommand` | deny (ask con `warn`, tranne se iniettato da una skill: deny) | [indice](/it/reference/gates/) |
| Lavoro che git può buttare via, un commit sul ramo predefinito, la rimozione della cartella del progetto | `PreToolUse` su `Bash` e `PowerShell`; `PreSkillShellCommand` | ask, anche con `warn`; il progetto può impostare `defaultBranchCommit` a `deny` o `off` | [git-discard-work](/it/reference/gates/git-discard-work/), [git-commit-default-branch](/it/reference/gates/git-commit-default-branch/), [project-folder-removal](/it/reference/gates/project-folder-removal/) |
| Rilevatori di segreti (dieci formati) | `PreToolUse` su `Write`, `Edit`, `NotebookEdit`; su `Bash` e `PowerShell` per il contenuto che un comando scrive in linea ([Scritture da shell](#scritture-da-shell-pretooluse-e-preskillshellcommand-su-bash-e-powershell)) | deny | [secrets](/it/reference/gates/secrets/) |
| Percorsi protetti | idem, per le destinazioni di scrittura che un comando di shell nomina | ask | [protected-path](/it/reference/gates/protected-path/) |
| File di configurazione di Emberdoor | `PreToolUse` su `Write`, `Edit`, `NotebookEdit` | ask, sempre | [emberdoor-config](/it/reference/gates/emberdoor-config/) |
| Impostazioni di Claude Code che spengono gli hook | `PreToolUse` su `Write`, `Edit`, `Bash` e `PowerShell` | ask, sempre | [hooks-off](/it/reference/gates/hooks-off/) |
| Lettura prima della scrittura | idem | ask | [read-before-write](/it/reference/gates/read-before-write/) |
| Gate dei connettori | `PreToolUse` su `mcp__.*` | ask; deny con `scale: enterprise` senza approvatore | [connector](/it/reference/gates/connector/) |
| Dichiarazioni di completamento | `Stop`, `SubagentStop` | block per un breve elenco di frasi, altrimenti una ricevuta | [verify-before-claiming](/it/reference/gates/verify-before-claiming/) |
| Ritorni dei subagenti | `SubagentStop` | block | [subagent-firewall](/it/reference/gates/subagent-firewall/) |
| Traccia strike | `SubagentStop` | contesto o block; è distribuito spento | [strike-check](/it/reference/gates/strike-check/) |
| Input illeggibile, comando troppo lungo | `PreToolUse` | deny | [unreadable-input](/it/reference/gates/unreadable-input/), [command-too-long](/it/reference/gates/command-too-long/) |

Le regole Bash sono confronti di pattern sul testo del comando, con un tokenizzatore che conosce la shell per `rm`, `git push`, `git reset` e `git clean`; non sono una sandbox. Un comando distruttivo nascosto dietro una variabile o un file di script non viene visto. Il corpo di un heredoc che viene solo scritto in un file (`cat > notes.md <<'EOF'`) non è letto come comandi, mentre un heredoc passato a una shell o a qualunque altro programma sì; la pagina di ogni regola, per esempio [rm-recursive-force](/it/reference/gates/rm-recursive-force/), indica le condizioni esatte. Lo stesso script giudica anche i file che un comando scrive, con le regole che incontra una Write: vedi [Scritture da shell](#scritture-da-shell-pretooluse-e-preskillshellcommand-su-bash-e-powershell). I comandi che solo leggono o stampano testo (`grep`, `cat`, `echo`, `git log`, `git commit -m`) sono esenti, a meno che uno stadio della stessa pipeline sia distruttivo.

`validate-contract.mjs` (`PostToolUse` su `Write` ed `Edit`) **non è un gate**: gira dopo la scrittura e restituisce le violazioni come contesto. Il percorso bloccante per i contratti è `blackboard_write`, che valida prima di scrivere. Vedi [Contratti](/it/concepts/contracts/).

## Scritture da shell: `PreToolUse` e `PreSkillShellCommand` su `Bash` e `PowerShell`

Le modalità auto e bypassPermissions di Claude Code instradano molte modifiche tramite la shell
([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), aperta),
dove il matcher `Write|Edit|NotebookEdit` non scatta mai. Per questo `guard-bash.mjs` trova anche i
file che un comando scrive e applica loro le regole dei segreti e dei percorsi protetti, dallo stesso elenco di regole
(`lib/write-rules.mjs`, condiviso con `guard-write.mjs`):

- **Segreti.** Il contenuto che il comando scrive in linea è analizzato dagli stessi rilevatori:
  gli argomenti di `echo` e `printf`, un heredoc o una here-string passati a `cat`, `tee` o a una
  redirezione senza comando, e lo script di `sed -i` o `perl -i`; in PowerShell, gli argomenti dei
  cmdlet di scrittura e una stringa o here-string in testa a una pipeline. Una corrispondenza è
  **negata, senza override**, a ogni livello di enforcement. L'esenzione per `.example`, `.sample`
  e `.template` e i tre valori di documentazione AWS valgono come per una Write. Una credenziale
  sulla riga di comando di un programma (`psql "postgres://…" > out.txt`) non è contenuto scritto
  in un file e non viene analizzata.
- **Percorsi protetti.** Una destinazione che corrisponde a `protectedPaths` **richiede conferma**
  con l'id di gate `protected-path`, con lo stesso override, come una Write su quel percorso. Le
  destinazioni sono quelle delle redirezioni (`>`, `>>`, `>|`, `&>`), di `tee`, `cp`, `mv`,
  `install`, `dd of=`, `sed -i`, `perl -i`, `truncate`, `rm`, `touch`, `curl -o` e dei cmdlet di
  scrittura di PowerShell. Una destinazione relativa è risolta rispetto alla directory di lavoro
  della sessione e a ogni `cd` che la precede; i glob sono espansi sui file presenti su disco e i
  gruppi di graffe testualmente; virgolette, symlink e maiuscole sono risolti come per una Write.
  Un comando che una skill inietta mentre si carica non può chiedere conferma, quindi lì
  la richiesta diventa un diniego che lo dice e stampa l'override.

La regola read-before-write **non** si applica alle scritture da shell. `mkdir` e `rmdir` non sono
giudicati.

**Che cosa è stato misurato.** Un corpus di 126 forme di scrittura da shell
(`plugins/emberdoor-core/test/fixtures/shell-writes.jsonl`) è stato etichettato `judgeable` o
`residual` prima di qualsiasi esecuzione. Misurato il 2026-12-07 su una sola macchina macOS, da
`plugins/emberdoor-core/test/shell-writes.test.mjs`: prima della modifica, 0 su 55 forme giudicabili
su percorso protetto chiedevano conferma e 0 su 22 forme giudicabili con segreto erano negate; dopo,
55 su 55 chiedono conferma e 22 su 22 sono negate, e 13 su 13 controlli negativi non ricevono alcuna decisione.
Il secondo corpus (`plugins/emberdoor-core/test/fixtures/shell-readonly.jsonl`) contiene 68 comandi
che non dovrebbero ricevere alcuna decisione: 57 di sola lettura (`cat`, `grep`, `sed -n`,
`git diff`, `2>/dev/null` e altri) e 11 aggiunti il 2026-12-08 a partire da falsi positivi misurati
su sessioni reali, dove un gate è scattato su testo mai eseguito (il corpo di un heredoc scritto in
un file, una stringa JavaScript, un percorso dal nome simile). Misurato il 2026-12-08 su una sola
macchina macOS: con il solo M82, 60 su 68 non ricevevano alcuna decisione e gli altri 8 erano
negati da regole più vecchie che leggevano come comandi del testo mai eseguito (una frase dentro
il corpo di un heredoc scritto in un file, una proprietà di nome `emberdoor` nel codice di
`node -e`). Dalla correzione degli heredoc (issue #166) tutti e 68 non ricevono alcuna decisione. Sono conteggi su quel corpus, non una garanzia sui comandi che ne restano fuori.

**Che cosa non è giudicato (il residuo).** L'hook riceve la stringa del comando e nient'altro. Le
36 forme residue del corpus, tutte:

- La destinazione non è sulla riga di comando:
  `> "$OUT"`, `> "$DIR/package-lock.json"`, `cd "$REPO" && echo x > file`,
  `F=package-lock.json; echo x > $F`, `> $(git rev-parse --show-toplevel)/file`,
  `sed -i … $(git ls-files '*.yml')`, `> .github/workflows/$NAME.yml`,
  `while read f; do echo x > "$f"; done`, `w() { cat > "$1"; }; w file`, `sed -i … **/*.lock`.
  Quattro di queste ricevono comunque una richiesta di conferma, in modo conservativo e senza che
  sia una promessa: una directory iniziale in variabile e un `cd` verso una variabile sono
  giudicati come se il file stesse nella radice del progetto, una variabile dentro un nome di file
  conserva la sua directory letterale, e `**` è percorso fino a 256 directory, oltre le quali si
  chiede conferma.
- Il contenuto non è sulla riga di comando, quindi la scansione dei segreti non può leggerlo (la
  destinazione resta giudicata): `echo "$CONTENT" > file`, `cat secrets.txt > file`.
- La scrittura avviene nel codice di un altro programma:
  `python3 -c "open(…, 'w')"`, `node -e "fs.writeFileSync(…)"`, `python3 - <<'EOF'`,
  `awk '{ print > "file" }'`, `find … -exec sed -i … {} +`, `… | xargs sed -i …`, `eval "…"`.
- I file scritti non sono nominati: `cp -r staging/. .github/`,
  `mv .github/workflows .github/workflows.off`, `tar -xf ci.tar -C .github/workflows`,
  `git apply ci.patch`. La forma con `tar` riceve la richiesta su questo corpus solo perché il nome
  dell'archivio si risolve dentro la directory protetta; i membri non vengono mai letti.
- **Un processo figlio scrive il file.** `npm install`, `make lockfile`, `./scripts/update-ci.sh`,
  `node scripts/gen-workflows.js`, `docker run -v "$PWD":/w …`. Uno script, `npm run`, `make` o un
  interprete che esegue un file scrive ciò che dice il suo codice, e nessun hook lo vede. È un
  limite degli hook, non una lacuna da chiudere.
- PowerShell, dove il parser non restituisce una destinazione di scrittura:
  `[IO.File]::WriteAllText(…)`, `$p = 'package-lock.json'; Set-Content $p`,
  `Set-Content -Path (Join-Path $PWD 'file')`, `ForEach-Object { Set-Content $_ }`,
  `Invoke-WebRequest -OutFile`, `Export-Csv`, `pwsh -File update-ci.ps1`, e il contenuto da una
  variabile (`Set-Content file $content`).

**Dove chiede conferma sul lavoro ordinario.** La regola è quella della Write, quindi chiede
ovunque chiederebbe una Write: `rm package-lock.json`, `touch yarn.lock`,
`git checkout -- package-lock.json` e `git restore` di un file protetto, e una copia verso un nome
protetto fuori dal progetto (`cp yarn.lock /tmp/copy.lock`) ricevono tutte la richiesta. Un
override `protected-path` con scadenza le silenzia.

## Fail closed, e quando un gate tace

Un gate non dà parere finché il progetto non ha eseguito `emberdoor init`, e con `enforcement: "off"` (`strike-check` segue invece le proprie due impostazioni). Due gate seguono un interruttore proprio: [`guard-test-authorization`](/it/reference/gates/guard-test-authorization/) è acceso in ogni cartella, anche prima di `emberdoor init`, e [`production-change`](/it/reference/gates/production-change/) è spento finché non elenchi i tuoi comandi. Superati questi interruttori, un payload che il gate non sa leggere è un deny, non un via libera, e un gate che lancia un'eccezione è un deny: [unreadable-input](/it/reference/gates/unreadable-input/). Cartelle `.git` annidate e `.emberdoor/` piantate non possono indebolire un gate: ogni `.emberdoor/` che governa vota e vince l'impostazione più severa.

Con `runtime.unsupported: "block"` nella configurazione (default `"warn"`), una versione di Claude Code troppo vecchia per eseguire una protezione attivata dal progetto trasforma in deny ogni chiamata controllata.

## Cosa fa ogni livello di enforcement

`enforcement` in `.emberdoor/config.json` è `gate` (predefinito), `warn` o `off`.

| Gate | `gate` | `warn` | `off` |
|---|---|---|---|
| Regole Bash | deny | ask (iniettato da skill: deny) | nessun parere |
| Rilevatori di segreti | deny | deny | nessun parere |
| Percorsi protetti, `emberdoor-config`, `read-before-write` | ask | ask | nessun parere |
| Gate dei connettori | ask | ask | nessun parere (spento anche con `connectors.gate: false`) |
| `verify-before-claiming` | block per un breve elenco di frasi, altrimenti una ricevuta | lo stesso (serve `verifyOnStop`) | non eseguito |
| Firewall dei subagenti | block | block | non eseguito |
| `strike-check` | secondo `lateralStrike` | secondo `lateralStrike` | secondo `lateralStrike` (`enforcement` non viene letto) |
| `guard-test-authorization` | deny | deny | deny (`enforcement` non viene letto) |
| `production-change`, quando lo accendi | ask | ask | ask (`enforcement` non viene letto) |

`strike-check` richiede anche `lateral.enabled: true`; con i valori distribuiti non fa nulla.

Con `warn` i rilevatori di segreti continuano a negare, perché una credenziale trapelata va ruotata, non ritentata. Su un comando iniettato da una skill non si può chiedere conferma: Claude Code tratta `ask` su `PreSkillShellCommand` come deny, e il messaggio lo dice.

## Override

`emberdoor init` crea `.emberdoor/overrides.json`:

```json
{
  "_comment": "Each override must state why it exists and when it expires. Expired overrides stop applying.",
  "overrides": []
}
```

Una voce indica l'id del gate, un motivo e una data di scadenza:

```json
{ "overrides": [ { "gate": "git-push-force", "reason": "Rewriting release/2.3; not shared yet", "expires": "2026-09-10" } ] }
```

- Id aggirabili: otto dei nove id delle regole Bash (tutti tranne `emberdoor-config-write`), `git-discard-work`, `git-commit-default-branch`, `protected-path` (un solo id per l'intero elenco) e `read-before-write`. `emberdoor-config-write`, segreti, `hooks-off`, `emberdoor-config`, `verify-before-claiming`, `subagent-firewall`, il gate dei connettori, `command-too-long` e `unreadable-input` non hanno id di override; ogni pagina indica la sua chiave di configurazione.
- Vince la prima voce per un id. Una voce con `expires` passata, mancante o che non è una data `YYYY-MM-DD` non si applica: un override permanente non è esprimibile.
- Un override conta solo se ogni `.emberdoor/` che governa lo ha attivo.
- Usarne uno per una regola Bash registra `gate_override_used` con la lunghezza e un hash del tuo motivo, mai il testo. `emberdoor doctor` fallisce sulle voci scadute ancora nel file.
- `overrides.json` è a sua volta protetto: una scrittura Bash è negata da `emberdoor-config-write` e una Edit chiede conferma con `emberdoor-config`, quindi un agente non può concedersi un override. Modificalo tu, o in un commit rivisto.

## Cosa viene registrato

Ogni decisione aggiunge una riga a `.emberdoor/metrics/events.jsonl` (in gitignore; nulla lascia la macchina): `gate_blocked` con id del gate e strumento, `gate_escalated` e `gate_warned` con un hash del percorso del file o lo strumento, `gate_override_used` con lunghezza e hash del motivo, e `gate_decision` quando il classificatore della modalità auto nega una chiamata, oppure quando una chiamata su cui un gate aveva fatto una domanda viene eseguita (`approved`) o non se ne vede l'esecuzione prima della fine della sessione (`unknown`). Il rifiuto di una persona non viene mai scritto come `denied`, perché Claude Code non dice a nessun hook come ha risposto una persona. I nomi di strumenti e agenti conservano solo lettere, cifre e `_.:-`. I tempi degli hook vanno in `timings.jsonl` accanto, così non spingono mai fuori dal log gli eventi dei gate. Se `events.jsonl` non è un file regolare (un link, una FIFO), non vi si scrive nulla e nessun hook resta in attesa. Conta per gate:

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs gates report [--json]
```

Exit `0` se misurato, `2` se il registro non è leggibile. Un gate che scatta di continuo ti dice qualcosa sul lavoro o su una regola sbagliata per questo progetto.

## Hook non bloccanti

| Hook | Evento | Cosa fa |
|---|---|---|
| `session-start.mjs` | `SessionStart` su `startup`, `resume`, `clear`, `compact`, `fork` | Inietta l'indice della memoria (tagliato oltre `indexTokenBudget`), l'elenco dei runbook e un riepilogo git di una riga |
| `prompt-context.mjs` | `UserPromptSubmit` | Inietta fino a 5 fatti pertinenti e i runbook attivati |
| `track-read.mjs` | `PostToolUse` | Riempie il registro di lettura per `read-before-write` |
| `lateral-inject.mjs` | `SubagentStart` | Invia la scheda del protocollo laterale agli agenti pilota se `lateral.enabled` è `true` |
| `precompact-persist.mjs` | `PreCompact` | Chiede di scrivere in memoria le decisioni non registrate |
| `model-switch.mjs` | `PostModelSwitch` | Registra una metrica `model_switch` e, se la cache era ancora calda, avvisa che la prossima richiesta parte senza |
| `session-end.mjs` | `SessionEnd` | Registra una riga di telemetria (budget 1,5 s) |
