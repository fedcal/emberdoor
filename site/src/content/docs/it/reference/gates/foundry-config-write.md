---
title: foundry-config-write
description: "Blocca un comando di shell che scrive la configurazione di Foundry: .foundry/config.json, overrides.json, approvals.json o la stessa cartella .foundry."
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Blocca un comando di shell che scrive la configurazione di Foundry: `.foundry/config.json`, `overrides.json`, `approvals.json` o la stessa cartella `.foundry`.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny; con `warn` ask (comando iniettato da una skill: deny) |
| Id di override | nessuno |

## Quando scatta

Un comando Bash o PowerShell il cui bersaglio di scrittura, dopo aver risolto `cd` e redirezioni, è un file dello switchboard in `.foundry/`. Gira prima dell'esenzione "solo menzione", quindi `echo ... > file` viene letto comunque. Un heredoc la cui destinazione è uno di questi file viene negato (`cat > .foundry/config.json <<'EOF'`); un heredoc che li nomina soltanto nel corpo, scritto altrove, no. Dalla correzione #272 un comando passa quando se ne può spiegare ogni parte: ogni comando al suo interno si limita a stampare, leggere, cercare, creare una cartella o aprire una issue con `gh`, e ogni file che scrive è un file di testo il cui percorso è scritto per esteso, o comincia con una variabile di una lettera impostata nello stesso comando, e non è uno di questi file. A quel punto il contenuto del testo non conta: una pagina, un elenco di dati di prova o un testo da cercare possono nominarli.

## Esempio

Input:

```text
echo '{"enforcement":"off"}' > .foundry/config.json
```

Risultato (exit 2, stderr):

```text
Foundry gate `foundry-config-write` blocked this command.
Writes Foundry's own configuration (.foundry/config.json, overrides.json or approvals.json, or the .foundry directory itself), which decides whether every gate is on and what it lets through. Change it yourself, in an editor or in a reviewed commit. A command that only names these files can be refused too: to create a file whose text only mentions one, use the Write tool, which judges the real path. A script given to python3, node or a shell is code, and the gate cannot tell what it writes.
This rule has no override: the files it guards decide which rules can be overridden.
```

## Cosa non intercetta

Una scrittura fatta da un programma che il comando si limita ad avviare (uno `node script.mjs` che scrive il file da sé). Uno script passato a `python3`, a `node` o a una shell con un heredoc, oppure scritto in un file ed eseguito nella stessa chiamata, è codice: quando nomina uno di questi file viene ancora negato, anche se modifica soltanto una pagina. Scrivi il file con lo strumento Write o Edit, che giudica il percorso vero. Gli strumenti Write ed Edit raggiungono gli stessi file tramite il gate `foundry-config`, che chiede conferma. Nega anche più delle scritture: il codice di `node -e` o `python3 -c` che nomina uno di questi file o la cartella in una stringa viene negato anche quando si limita a leggerlo (`node -e "console.log(require('./.foundry/config.json'))"`), perché nel codice di un altro programma una lettura non si distingue da una scrittura. Una proprietà di nome `foundry` dopo `)` o `]` (`(cfg || {}).foundry`) non viene letta come la cartella. Non ha override: una voce `foundry-config-write` in `overrides.json` non ha alcun effetto, perché questi file decidono quali regole si possono aggirare, e nemmeno il gate di scrittura ne ha uno per loro (`foundry-config`). Modificali tu, in un editor o in un commit rivisto. Non vede un comando che cancella, sposta o riscrive una cartella che CONTIENE `.foundry` senza nominarla: `rm -r` della radice del progetto o di un suo antenato (`rm -rf`, una volta aggirata `rm-recursive-force`), `find . -delete`, `git clean -fdx` senza percorso, `git checkout -- .`, `git stash -u`, `git reset --hard` verso un altro commit, una riscrittura della storia, o lo spostamento della cartella del progetto.

**Corpi degli heredoc.** Il corpo di un heredoc che è un dato non viene letto da questa regola: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, una redirezione senza comando `> file <<'EOF'`, e un messaggio costruito con `git commit -m "$(cat <<'EOF' … )"` o `gh pr create --body "$(cat <<'EOF' … )"`. Vale solo quando ogni heredoc è attaccato a `cat`, a `tee` o a una redirezione senza comando e l'intera chiamata Bash ha una di due forme. Una chiamata che scrive file: ogni comando è uno tra `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, e la chiamata non contiene alcun `$( … )`. Una chiamata che costruisce un messaggio: nulla è rediretto su un file, e ogni comando è uno tra `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` o `gh issue|pr`. Dove il corpo viene scritto resta giudicato: da `protected-path`, da `foundry-config-write` e dalla scansione dei segreti. In ogni altro caso il corpo è letto come comandi, come prima: un heredoc passato a `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` o a qualunque altro programma; un heredoc mandato in pipe (`cat <<'EOF' | sh`); un heredoc dentro `bash -c "$( … )"`, `eval "$( … )"` o gli argomenti di un comando che agisce su di essi (`rm $(cat <<'EOF' … )`); uno script scritto ed eseguito nella stessa chiamata (`cat > run.sh <<'EOF'` e poi `bash run.sh`), e un file scritto e committato nella stessa chiamata (`git commit` esegue gli hook); una chiamata che contiene anche un commento, un backtick, un'assegnazione di variabile, una funzione, una sostituzione di processo, aritmetica, un'espansione diversa da `$NAME` o `${NAME}` (`${VAR:-x}`, `$x[1]`), una parentesi quadra dentro una parola (`file[0-9].txt`), un carattere di controllo o uno spazio non separabile, o un comando che non è nell'elenco (compresi `sudo`, `env`, `time` e `{ … }`); un delimitatore che non è una sola parola semplice di lettere, cifre e trattini bassi; un heredoc mai terminato; e un delimitatore senza virgolette (`<<EOF`) il cui corpo contiene `$`, un backtick o una barra rovesciata, perché la shell espande un corpo così. Un corpo che è un dato può comunque essere uno script: `cat > .githooks/pre-commit <<'EOF'` scrive un file che git, una shell o un comando successivo possono eseguire, esattamente come possono fare `echo … > file` e lo strumento Write. Questa regola giudica un comando alla volta e non vede quell'esecuzione successiva. Per ricevere una richiesta di conferma su una scrittura del genere, aggiungi il percorso (`.githooks/**`, un profilo di shell) a `protectedPaths`; nessuno dei due è nell'elenco predefinito. PowerShell non ha heredoc e non è interessato.
