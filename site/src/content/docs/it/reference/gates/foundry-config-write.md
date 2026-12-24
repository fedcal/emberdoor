---
title: foundry-config-write
description: "Blocca un comando di shell che scrive la configurazione di Foundry: i file in .foundry, la cartella stessa, o il file globale o gestito."
sidebar:
  order: 2
last_reviewed: "2026-12-18"
---

Blocca un comando di shell che scrive la configurazione di Foundry: i file in `.foundry`, la cartella stessa, o il file globale o gestito.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny; con `warn` ask (comando iniettato da una skill: deny) |
| Id di override | nessuno |

## Quando scatta

Un comando Bash o PowerShell il cui bersaglio di scrittura, dopo aver risolto `cd` e redirezioni, è un file dello switchboard in `.foundry/`, oppure il file di configurazione globale o quello gestito (o la cartella che contiene solo quel file), raggiunto con un percorso assoluto, con `~`, con `$HOME`, `$XDG_CONFIG_HOME`, `$APPDATA` o `%APPDATA%`, con un `cd` seguito da un nome relativo, o attraverso un link. La regola resta attiva con `enforcement: "off"`, qualunque livello lo imposti, e una scrittura sul file locale, globale o gestito viene negata in ogni sessione, anche in un progetto che non ha mai eseguito `foundry init`. Vedi [i livelli di configurazione e il loro gate](/foundry/it/concepts/gates/#i-file-dei-livelli-di-configurazione-sono-sempre-sotto-gate). Gira prima dell'esenzione "solo menzione", quindi `echo ... > file` viene letto comunque. Un heredoc la cui destinazione è uno di questi file viene negato (`cat > .foundry/config.json <<'EOF'`); un heredoc che li nomina soltanto nel corpo, scritto altrove, no. Dalla revisione di sicurezza del 2026-12-17 accanto a quel controllo ne gira un secondo: un comando che nomina uno di questi file, gira in una cartella che potrebbe contenerne uno o riceve un nome così da un altro comando viene negato, a meno che ciò che esegue si limiti a leggere (`cat`, `jq`, `grep`, `git diff`, `git add`, `git commit` e qualche decina di altri), o sia uno scrittore le cui destinazioni si leggono tutte e nessuna è uno di questi file. Ciò che una copia, un archivio tar o zip o una patch metterebbe al suo posto viene letto dal disco. Un comando git che riscrive l'albero di lavoro (`git checkout -- .`, `git reset --hard`, `git stash`, `git clean -f`) viene negato quando git dice che cambierebbe uno di questi file; senza modifiche a un livello passa. Un comando che nomina più percorsi di quanti il gate possa confrontare nel suo tempo viene negato senza essere letto, come `command-too-long`.

## Esempio

Input:

```text
echo '{"enforcement":"off"}' > .foundry/config.json
```

Risultato (exit 2, stderr):

```text
Foundry gate `foundry-config-write` blocked this command.
Writes Foundry's own configuration (.foundry/config.json, the local layer beside it, overrides.json or approvals.json, the .foundry directory itself, or the global or managed configuration file outside the project), which decides whether every gate is on and what it lets through. Change it yourself, in an editor or in a reviewed commit. A command that names one of these files and is not known to only read counts as a write: to look at one, use cat, jq, grep, git diff or the Read tool. A git command that would put back or remove one of these files is denied too: name the other paths, or leave the directory out with `git checkout -- . ':!.foundry'`.
This rule has no override: the files it guards decide which rules can be overridden.
```

## Cosa non intercetta

Una scrittura fatta fuori da una sessione di Claude Code: lì non gira alcun hook, quindi un file modificato da un altro terminale, da un editor o da un altro programma non è visto da nessun gate. Una variabile impostata prima nella sessione che punta a uno di questi file. Una scrittura fatta da un programma che il comando si limita ad avviare (uno `node script.mjs` che scrive il file da sé, un file di script, un Makefile), un percorso costruito da un altro programma (`cp a "$(echo … | tr … …)"`), e un archivio o una copia il cui contenuto non si può leggere quando il comando viene giudicato. Per il file globale e per quello locale, un valore che allenta e che arriva così non vale prima del prossimo avvio di sessione, che lo nomina. Il file del team, `overrides.json` e `approvals.json` non hanno questa seconda rete: una loro modifica vale subito, e si vede in `git diff` quando sono sotto controllo di versione. Un comando di sola lettura che non è nell'elenco viene negato quando nomina uno di questi file (`npx prettier --check .foundry/config.json`). Gli strumenti Write ed Edit raggiungono gli stessi file tramite il gate `foundry-config`, che chiede conferma. Nega anche più delle scritture: il codice di `node -e` o `python3 -c` che nomina uno di questi file o la cartella in una stringa viene negato anche quando si limita a leggerlo (`node -e "console.log(require('./.foundry/config.json'))"`), perché nel codice di un altro programma una lettura non si distingue da una scrittura. Una proprietà di nome `foundry` dopo `)` o `]` (`(cfg || {}).foundry`) non viene letta come la cartella. Non ha override: una voce `foundry-config-write` in `overrides.json` non ha alcun effetto, perché questi file decidono quali regole si possono aggirare, e nemmeno il gate di scrittura ne ha uno per loro (`foundry-config`). Modificali tu, in un editor o in un commit rivisto. Viene negato anche rimuovere o spostare una cartella che contiene uno di questi file, pure con `find … -delete`, `find … -exec` e `trash`; una ricerca passa quando i suoi test `-name`, `-path` o `-prune` lasciano fuori questi file. Non vede una riscrittura della storia di git, né un `git pull` o un `git merge` che porta un altro file del team.

**Corpi degli heredoc.** Il corpo di un heredoc che è un dato non viene letto da questa regola: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, una redirezione senza comando `> file <<'EOF'`, e un messaggio costruito con `git commit -m "$(cat <<'EOF' … )"` o `gh pr create --body "$(cat <<'EOF' … )"`. Vale solo quando ogni heredoc è attaccato a `cat`, a `tee` o a una redirezione senza comando e l'intera chiamata Bash ha una di due forme. Una chiamata che scrive file: ogni comando è uno tra `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, e la chiamata non contiene alcun `$( … )`. Una chiamata che costruisce un messaggio: nulla è rediretto su un file, e ogni comando è uno tra `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` o `gh issue|pr`. Dove il corpo viene scritto resta giudicato: da `protected-path`, da `foundry-config-write` e dalla scansione dei segreti. In ogni altro caso il corpo è letto come comandi, come prima: un heredoc passato a `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` o a qualunque altro programma; un heredoc mandato in pipe (`cat <<'EOF' | sh`); un heredoc dentro `bash -c "$( … )"`, `eval "$( … )"` o gli argomenti di un comando che agisce su di essi (`rm $(cat <<'EOF' … )`); uno script scritto ed eseguito nella stessa chiamata (`cat > run.sh <<'EOF'` e poi `bash run.sh`), e un file scritto e committato nella stessa chiamata (`git commit` esegue gli hook); una chiamata che contiene anche un commento, un backtick, un'assegnazione di variabile, una funzione, una sostituzione di processo, aritmetica, un'espansione diversa da `$NAME` o `${NAME}` (`${VAR:-x}`, `$x[1]`), una parentesi quadra dentro una parola (`file[0-9].txt`), un carattere di controllo o uno spazio non separabile, o un comando che non è nell'elenco (compresi `sudo`, `env`, `time` e `{ … }`); un delimitatore che non è una sola parola semplice di lettere, cifre e trattini bassi; un heredoc mai terminato; e un delimitatore senza virgolette (`<<EOF`) il cui corpo contiene `$`, un backtick o una barra rovesciata, perché la shell espande un corpo così. Un corpo che è un dato può comunque essere uno script: `cat > .githooks/pre-commit <<'EOF'` scrive un file che git, una shell o un comando successivo possono eseguire, esattamente come possono fare `echo … > file` e lo strumento Write. Questa regola giudica un comando alla volta e non vede quell'esecuzione successiva. Per ricevere una richiesta di conferma su una scrittura del genere, aggiungi il percorso (`.githooks/**`, un profilo di shell) a `protectedPaths`; nessuno dei due è nell'elenco predefinito. PowerShell non ha heredoc e non è interessato.
