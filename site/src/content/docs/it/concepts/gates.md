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

Un gate non dà parere finché il progetto non ha eseguito `emberdoor init`, e con `enforcement: "off"` (`strike-check` segue invece le proprie due impostazioni), con un'eccezione: una scrittura su un file dei livelli di configurazione viene giudicata prima di entrambi gli interruttori ([più sotto](#i-file-dei-livelli-di-configurazione-sono-sempre-sotto-gate)). Superati questi interruttori, un payload che il gate non sa leggere è un deny, non un via libera, e un gate che lancia un'eccezione è un deny: [unreadable-input](/it/reference/gates/unreadable-input/). Cartelle `.git` annidate e `.emberdoor/` piantate non possono indebolire un gate: ogni `.emberdoor/` che governa vota e vince l'impostazione più severa.

Con `runtime.unsupported: "block"` nella configurazione (default `"warn"`), una versione di Claude Code troppo vecchia per eseguire una protezione attivata dal progetto trasforma in deny ogni chiamata controllata.

## Cosa fa ogni livello di enforcement

`enforcement` in `.emberdoor/config.json` è `gate` (predefinito), `warn` o `off`.

| Gate | `gate` | `warn` | `off` |
|---|---|---|---|
| Regole Bash | deny | ask (iniettato da skill: deny) | nessun parere |
| Rilevatori di segreti | deny | deny | nessun parere |
| `emberdoor-config-write` (una scrittura da shell su un file di configurazione) | deny | ask (iniettato da skill: deny) | deny |
| `emberdoor-config` (una Write o Edit di un file di configurazione) | ask | ask | ask |
| Percorsi protetti, `read-before-write` | ask | ask | nessun parere |
| Gate dei connettori | ask | ask | nessun parere (spento anche con `connectors.gate: false`) |
| `verify-before-claiming` | block per un breve elenco di frasi, altrimenti una ricevuta | lo stesso (serve `verifyOnStop`) | non eseguito |
| Firewall dei subagenti | block | block | non eseguito |
| `strike-check` | secondo `lateralStrike` | secondo `lateralStrike` | secondo `lateralStrike` (`enforcement` non viene letto) |

`strike-check` richiede anche `lateral.enabled: true`; con i valori distribuiti non fa nulla.

Con `warn` i rilevatori di segreti continuano a negare, perché una credenziale trapelata va ruotata, non ritentata. Su un comando iniettato da una skill non si può chiedere conferma: Claude Code tratta `ask` su `PreSkillShellCommand` come deny, e il messaggio lo dice.

## I file dei livelli di configurazione sono sempre sotto gate

La configurazione di Emberdoor ha più livelli: un file globale per una persona su tutti i progetti, il file del team tracciato nel progetto, un file locale per una persona in un progetto, e un file gestito che installa un amministratore. Per ogni chiave il valore in vigore viene dal livello più vicino che la imposta (locale, poi team, poi globale, poi il predefinito), un blocco del team limita ciò che un livello personale può fare, e il file gestito sta sopra tutto: [Livelli di configurazione](/it/reference/configuration/#livelli). Un livello personale può spegnere i gate, `enforcement: "off"` compreso, a meno che il team non blocchi la chiave. Quindi il gate sulle scritture di questi file è l'unica cosa che separa un agente dai gate spenti, e non dipende da nessuno di essi.

| Livello | File | Chi lo scrive |
|---|---|---|
| globale | `$XDG_CONFIG_HOME/emberdoor/config.json` quando la variabile contiene un percorso assoluto, altrimenti `~/.config/emberdoor/config.json`; su Windows `%APPDATA%\emberdoor\config.json`, altrimenti `%USERPROFILE%\AppData\Roaming\emberdoor\config.json` | tu, per ogni progetto sulla macchina |
| team | `.emberdoor/config.json`, con `overrides.json` e `approvals.json` | il team, in un commit rivisto |
| locale | `.emberdoor/config.local.json` | tu, per un solo progetto; mai tracciato |
| gestito | macOS `/Library/Application Support/Emberdoor/managed-config.json`; Linux e WSL `/etc/emberdoor/managed-config.json`; Windows `C:\Program Files\Emberdoor\managed-config.json` | un amministratore |

Il percorso gestito segue le impostazioni gestite di Claude Code, che stanno nelle cartelle sorelle `/Library/Application Support/ClaudeCode/`, `/etc/claude-code/` e `C:\Program Files\ClaudeCode\`. Nessuna variabile d'ambiente lo sposta, e il percorso Windows è il disco `C:` letterale, perché una sessione capace di puntarlo altrove potrebbe togliere l'unico livello che nessuno deve poter scavalcare. Il file globale è sotto gate sia nella posizione indicata dall'ambiente sia in quella predefinita sotto la home, tutte e due: impostare `XDG_CONFIG_HOME` o `HOME` in una sessione non lascia l'altra posizione scrivibile senza che nessuno la veda.

Cosa fa il gate, in ogni sessione:

- Una Write, Edit o NotebookEdit su uno di questi file riceve la richiesta di conferma ([emberdoor-config](/it/reference/gates/emberdoor-config/)); un comando di shell che scrive il file del team, `overrides.json`, `approvals.json` o `decisions.jsonl` viene negato, e uno che scrive solo il file locale, globale o gestito o `rules.json` riceve la richiesta di conferma ([emberdoor-config-write](/it/reference/gates/emberdoor-config-write/)); una chiamata a un connettore i cui argomenti ne nominano uno, come percorso o dentro un comando, riceve la richiesta di conferma, e così una chiamata con più percorsi o comandi di quanti il gate ne controlli. Nessuno ha un override.
- `enforcement: "off"` non lo silenzia, qualunque livello lo imposti: ogni caso diventa allora una domanda. Tutto il resto che `off` silenzia resta silenzioso.
- Il file globale, quello locale e quello gestito sono sotto gate anche in un progetto che non ha mai eseguito `emberdoor init`. Lì non viene registrato nulla, perché registrare creerebbe `.emberdoor/`. I file del team di un progetto così non sono sotto gate: non c'è ancora un progetto Emberdoor da proteggere.
- Un link simbolico a uno di questi file, un link al suo posto, un hard link (anche al file del team e a quello locale), e la cartella che contiene solo il file globale o quello gestito sono il file. Un nome che differisce solo in modi che un file system può ignorare (maiuscole e minuscole, una lettera con la stessa maiuscola, una legatura, il modo in cui è composto un accento) è lo stesso nome su ogni sistema; su Windows lo è anche uno che differisce per punti o spazi finali o per `::$DATA`.

Come decide il gate di shell. Non cerca i comandi che scrivono, perché quell'elenco non finisce mai. Si pone la domanda opposta. Un comando che nomina un file dei livelli, gira in una cartella che potrebbe contenerne uno, o riceve il nome di un livello da un altro comando (`echo FILE | xargs cp e`) viene fermato, con un rifiuto o una domanda come detto sopra, a meno che ciò che esegue si limiti a leggere (`cat`, `jq`, `grep`, `head`, `ls`, `diff`, `git diff`, `git log`, `git show`, `git add`, `git commit`, `gh` e qualche decina di altri), o sia uno scrittore come `cp`, `mv` o `tee` le cui destinazioni si leggono tutte e nessuna è un livello. Per guardare un file dei livelli usa uno di questi, o lo strumento Read. Più in dettaglio:

- Le variabili assegnate nello stesso comando, `${VAR:-default}`, `$PWD` e `$(pwd)` vengono espanse; una parte che non si può conoscere conta come qualunque cosa.
- Una destinazione che contiene una variabile non fissata dal comando stesso conta come un livello quando lo stesso comando ne nomina uno, anche se il nome intorno alla variabile sembra innocuo: `cat .emberdoor/config.json; cp a "dist-$v"` viene negato, e passa con `v=1.2;` davanti ([#294](https://github.com/fedcal/emberdoor/issues/294)). Esegui la lettura e la scrittura in due comandi, scrivi la destinazione per esteso, o usa gli strumenti Read e Write.
- Dopo un `cd` di cui il gate non sa dire la cartella, un comando che si limita a stampare passa (`cd "$(git rev-parse --show-toplevel)" && cat .emberdoor/config.json`). Se contiene una variabile, una redirezione o qualunque altro programma, `git diff` compreso, viene negato; lo stesso vale per l'aritmetica su un nome, come `$((i + 1))`, tra virgolette accanto a un livello ([#230](https://github.com/fedcal/emberdoor/issues/230)). Esegui la lettura da sola, o indica la sua cartella per nome.
- Viene provata ogni cartella in cui il comando potrebbe trovarsi: un `cd` che può essere fallito, che sta in una pipeline, in una subshell o in un ciclo aggiunge una cartella, non ne sostituisce una.
- I wrapper vengono attraversati (`timeout`, `nice`, `sudo`, `env`, `stdbuf`, `command`, `exec`), e una parola di comando ridefinita nel comando, presa da una variabile o da una sostituzione, o trovata attraverso un `PATH` cambiato non è un lettore.
- Ciò che una copia (`cp -R`, `rsync`, `ditto`, `mv`, `ln`), un archivio tar o zip (anche gzip) o una patch (`git apply`, `patch`) metterebbe al suo posto viene letto dal disco: `cp -R evil/. .` porta una domanda quando `evil/` contiene un file dei livelli, e `cp -R . /tmp/backup` passa.
- Con un file locale presente portano una domanda i comandi git che cambiano ciò che git traccia senza nominarlo: `git read-tree`, `git update-index --force-remove`, `git add -f` di tutto, `rm .git/index`.
- Il corpo di un heredoc è un dato, a meno che il comando possa eseguirlo: passato a una shell, scritto in uno script che il comando poi esegue, o con un `$( … )` sotto un delimitatore senza virgolette. Un messaggio di commit o di pull request costruito con `"$(cat <<'EOF' … )"` non viene letto. Non viene letto nemmeno il testo salvato in un file di dati (`.json`, `.md`, `.txt`, `.log` e simili) accanto a `node script.mjs`, `node --test FILE` o `gh issue create`; accanto a un comando che il gate non conosce, sì. Per creare un file il cui testo nomina un file di livello, lo strumento Write funziona sempre.
- Un comando oltre i 100.000 caratteri viene negato senza essere letto ([command-too-long](/it/reference/gates/command-too-long/)); con `enforcement: "off"`, e in un progetto che non ha mai eseguito `emberdoor init`, porta una domanda. Uno che nomina più percorsi di quanti il gate possa confrontare porta una domanda ovunque, e così una scrittura più grande di quanto l'hook possa leggere.

Ciò che la riga di comando non mostra: un file di script o un Makefile eseguito per nome, un programma che costruisce il percorso da sé, un archivio o una copia il cui contenuto non si può leggere quando il comando viene giudicato (una pipe, una sorgente remota, bzip2, xz, 7z). Non vengono seguite nemmeno alcune grafie delle shell stesse: zsh e PowerShell hanno forme proprie per una variabile o per un nome di file che il gate non legge. Per un livello personale messo al suo posto in questo modo vale la registrazione della sessione. Il file del team, `overrides.json` e `approvals.json` non hanno una seconda rete ([#293](https://github.com/fedcal/emberdoor/issues/293)): una loro modifica vale subito, e si vede in `git diff`. Il gate sul testo è un aiuto contro gli errori, non una sandbox; per limitare ciò che un comando può scrivere usa la sandbox di Claude Code o i permessi del sistema operativo.

I comandi git che riscrivono file dell'albero di lavoro vengono giudicati per ciò che farebbero a un livello: `git checkout` e `git restore` di percorsi, `git reset --hard`, `git checkout -f`, `git switch --discard-changes`, `git stash` in ogni forma che scrive, `git clean -f`, `git rm` e `git checkout-index`. Quando i loro percorsi non possono coprire un file di livello, letti con le regole di git (glob, `:/`, esclusioni), passano subito. Quando possono, il gate chiede a git che cosa diventerebbe il livello, dall'indice, dal commit o dallo stash, e ti chiede conferma solo per un cambiamento. Così `git reset --hard` e `git checkout -- .` passano quando nessun livello ha una modifica non committata, e portano una domanda quando ne scarterebbero una; lo stesso vale per `git stash -a` e `git clean -fdx` finché esiste un file locale. Per lasciare fuori un livello, nomina gli altri percorsi o escludilo: `git checkout -- . ':!.emberdoor'`. Più comandi git in una chiamata vengono seguiti uno dopo l'altro: `add`, `commit`, `stash`, `fetch`, `switch`, `reset`, `merge` e simili, quindi `git stash && git stash pop` passa quando nessun livello ha una modifica. Il gate ti chiede conferma quando non può seguirli (un ciclo, `bash -c`, `git update-ref`, un archivio aperto prima), quando git è puntato altrove (`GIT_DIR`, `--git-dir`, `-c core.…`) e quando git fallisce. Un programma che non è git (`npm test && git stash`) non è un motivo per chiedere. Il cambio di branch senza forzare resta permesso, come `git pull` e `git merge`: vale il file del team dell'altro branch, perché il file del team si rivede nei commit, e un gate che nega `git switch` finisce disattivato.

**La registrazione della sessione.** All'avvio una sessione registra, per il suo id, un'impronta e i valori dei gate di ogni file personale dei livelli che trova, in `~/.local/state/emberdoor/layer-records/` (`AppData\Local\emberdoor\layer-records` sotto la home su Windows), che è sotto gate come un file dei livelli. Da lì in poi ogni chiave di gate ha il più severo di due valori: quello che danno i file adesso e quello che davano all'avvio della sessione. Un irrigidimento vale subito. Un allentamento da un file nuovo o modificato aspetta il prossimo avvio di sessione, che lo nomina. Ogni avvio di sessione, tranne dopo una compattazione, ti dice ogni chiave di gate che un livello personale o quello gestito allenta, con il file e il valore, ogni chiave trattenuta, e ogni impostazione di gate di un file personale che non si applica, con il motivo. Una registrazione viene scritta solo quando esiste un file personale, solo da una sessione che parte (`startup`, `clear`, `fork`), una volta per id, e mai rinnovata da una ripresa o da una compattazione; nessuna registrazione significa il valore del team. `emberdoor config show` e `emberdoor doctor` rispondono per una sessione che parte adesso.

Cosa non può fare:

- **Vede solo ciò che fa una sessione di Claude Code.** Un file modificato da un altro terminale, in un editor, da uno script eseguito fuori da una sessione o da un altro programma non è visto da nessun hook. Il file gestito è protetto da questo dai permessi del sistema operativo sulla sua cartella; il file globale e quello locale soltanto dal tuo account.
- **Non è un confine contro un programma che gira come te.** Un programma così può scrivere un file dei livelli e la sua registrazione, avviare una nuova sessione (`claude -p`) che si fida del file, cambiare l'ambiente con cui Claude Code avvia gli hook, spegnere gli hook in `.claude/settings.json`, o modificare il plugin. L'avvio di quella nuova sessione nomina la chiave allentata.
- Un comando di sola lettura che l'elenco non conosce viene negato quando nomina un file dei livelli (`npx prettier --check .emberdoor/config.json`). Usa `cat` o `jq`, o chiedi di aggiungere il comando.
- Una cartella sopra la cartella di configurazione può essere spostata o sostituita senza nominare il file (`mv ~/.config ~/.config.old`); la rimozione di una cartella che contiene un file dei livelli è negata quando il comando la nomina, e `rsync --delete` e `git clean` non vengono seguiti.
- Su WSL `/etc/emberdoor` può essere scrivibile dall'utente, come la documentazione di Claude Code segnala per `/etc/claude-code`; un amministratore della macchina può sempre modificare il file gestito.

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

Ogni decisione aggiunge una riga a `.emberdoor/metrics/events.jsonl` (in gitignore; nulla lascia la macchina): `gate_blocked` con id del gate e strumento, `gate_escalated` e `gate_warned` con un hash del percorso del file o lo strumento, `gate_override_used` con lunghezza e hash del motivo, e `gate_decision` quando il classificatore della modalità auto nega una chiamata. I nomi di strumenti e agenti conservano solo lettere, cifre e `_.:-`. I tempi degli hook vanno in `timings.jsonl` accanto, così non spingono mai fuori dal log gli eventi dei gate. Se `events.jsonl` non è un file regolare (un link, una FIFO), non vi si scrive nulla e nessun hook resta in attesa. Conta per gate:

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
| `model-switch.mjs` | `PostModelSwitch` | Registra una metrica `model_switch` |
| `session-end.mjs` | `SessionEnd` | Registra una riga di telemetria (budget 1,5 s) |

## Ogni hook registrato

Una riga per ogni voce di `hooks.json` di ogni plugin. Ogni plugin dichiara i propri hook in `data/hook-registry.json`; la tabella qui sotto è generata da quelle dichiarazioni, e `emberdoor hooks list` stampa le stesse righe con lo stato di ciascun hook nel tuo progetto (`on`, `off` con la chiave e il valore che lo hanno spento, oppure `inactive` prima di `emberdoor init`). Un test fallisce quando una voce di `hooks.json` non ha una dichiarazione.

La classe dice cosa può fare un hook, e cosa fa quando non riesce a fare il suo lavoro:

- `gate`: decide prima che una chiamata venga eseguita. Un crash e un input illeggibile negano entrambi la chiamata.
- `stop-gate`: può rimandare indietro un turno (`Stop`, `SubagentStop`). Su un crash o un input illeggibile blocca una volta, dicendo che il controllo non è stato eseguito, e la volta successiva lascia passare (`block-once`). Blocca solo dopo aver creato un marcatore in `.emberdoor/scratch/`, che porta il nome del gate e della sessione; un marcatore già presente lo fa passare. Per i fallimenti di cui riesce a leggere il payload, un gate non rimanda quindi mai indietro la stessa sessione due volte di seguito. Un payload che non riesce a leggere non nomina alcuna sessione e ha un solo marcatore per gate e progetto: il limite è di due blocchi di seguito; in ogni caso non c'è alcun ciclo. Blocca solo in un progetto inizializzato in cui il gate è acceso, mai su una continuazione che il runtime segna `stop_hook_active`; ogni fallimento è registrato come `gate_could_not_measure`. Un payload a un limite di stdin, e una trascrizione che `stop-verify` non riesce a leggere, non danno alcun parere e sono registrati allo stesso modo; `emberdoor gates report` ne stampa il conteggio.
- `context`: aggiunge testo alla sessione. Non dà mai un parere.
- `record`: scrive un registro o una metrica. Non dà mai un parere.

Le ultime due colonne sono provate da un test per ogni hook, eseguito sullo script reale.

Ogni hook smette inoltre di leggere il proprio input a due limiti, dichiarati per hook nello stesso file: una scadenza di inattività (non arriva alcun byte per quel tempo e la pipe è ancora aperta) e un limite di dimensione. A uno dei due limiti un `gate` nega la chiamata, con un motivo che dice che l'input era illeggibile, e ogni altro hook non dà alcun parere. La scadenza è al massimo metà del timeout che `hooks.json` assegna all'hook, così un hook risponde prima che Claude Code lo fermi. Questi limiti sono fissi nel plugin: nessuna chiave di configurazione li modifica per ora, quindi non puoi abbassarli per il tuo progetto.

<!-- gen:hook-registry -->
| Hook | Plugin | Classe | Registrato su | Chiave che lo spegne | Scadenza e limite dell'input | In caso di crash | Con input illeggibile |
|---|---|---|---|---|---|---|---|
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUse`, `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUse`, `mcp__.*` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUseFailure`, `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUseFailure`, `mcp__.*` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PreSkillShellCommand`, `Bash\|PowerShell` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `session-start` | `emberdoor-core` | `context` | `SessionStart`, `startup\|resume\|clear\|compact\|fork` | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `prompt-context` | `emberdoor-core` | `context` | `UserPromptSubmit`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreToolUse`, `Bash\|Monitor` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreToolUse`, `PowerShell` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `guard-write` | `emberdoor-core` | `gate` | `PreToolUse`, `Write\|Edit\|NotebookEdit` | `enforcement` | 2000 ms, 32 MiB | `deny` | `deny` |
| `guard-read` | `emberdoor-core` | `gate` | `PreToolUse`, `Read\|Grep` | `enforcement` | 2000 ms, 32 MiB | `deny` | `deny` |
| `connector-gate` | `emberdoor-core` | `gate` | `PreToolUse`, `mcp__.*` | `enforcement`, `connectors.gate` | 2000 ms, 32 MiB | `deny` | `deny` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreSkillShellCommand`, `Bash` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreSkillShellCommand`, `PowerShell` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `validate-contract` | `emberdoor-core` | `context` | `PostToolUse`, `Write\|Edit` | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `track-read` | `emberdoor-core` | `record` | `PostToolUse`, `Read\|Grep\|Write\|Edit\|NotebookEdit` | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `receipt-relay` | `emberdoor-core` | `context` | `PostToolUse`, `Agent\|Task` | `enforcement`, `verifyOnStop`, `verify.gate`, `verify.subagents` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `lateral-inject` | `emberdoor-core` | `context` | `SubagentStart`, ogni chiamata | `lateral.enabled` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `subagent-firewall` | `emberdoor-core` | `stop-gate` | `SubagentStop`, ogni chiamata | `enforcement` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `strike-check` | `emberdoor-core` | `stop-gate` | `SubagentStop`, ogni chiamata | `lateralStrike`, `lateral.enabled` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `stop-verify` | `emberdoor-core` | `stop-gate` | `SubagentStop`, ogni chiamata | `enforcement`, `verifyOnStop` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `stop-verify` | `emberdoor-core` | `stop-gate` | `Stop`, ogni chiamata | `enforcement`, `verifyOnStop` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `precompact-persist` | `emberdoor-core` | `context` | `PreCompact`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `session-end` | `emberdoor-core` | `record` | `SessionEnd`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `model-switch` | `emberdoor-core` | `record` | `PostModelSwitch`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `permission-denied` | `emberdoor-core` | `record` | `PermissionDenied`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `guard-claims` | `emberdoor-growth` | `gate` | `PreToolUse`, `Write\|Edit` | `enforcement`, `growth.claimGuard` | 2000 ms, 32 MiB | `deny` | `deny` |
| `office-record` | `emberdoor-office` | `record` | `SessionStart`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `UserPromptSubmit`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `SubagentStart`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `SubagentStop`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PreToolUse`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PostToolUse`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PostToolUseFailure`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PostToolBatch`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PermissionRequest`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PermissionDenied`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `TaskCreated`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `TaskCompleted`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `Stop`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `StopFailure`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `SessionEnd`, ogni chiamata | nessuna | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
<!-- /gen:hook-registry -->
