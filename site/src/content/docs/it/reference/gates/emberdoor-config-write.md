---
title: emberdoor-config-write
description: "Blocca un comando di shell che scrive la configurazione di Emberdoor: .emberdoor/config.json, overrides.json, approvals.json o la stessa cartella .emberdoor."
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Blocca un comando di shell che scrive la configurazione di Emberdoor: `.emberdoor/config.json`, `overrides.json`, `approvals.json` o la stessa cartella `.emberdoor`.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny; con `warn` ask (comando iniettato da una skill: deny) |
| Id di override | nessuno |

## Quando scatta

Un comando Bash o PowerShell il cui bersaglio di scrittura, dopo aver risolto `cd` e redirezioni, è un file dello switchboard in `.emberdoor/`. Gira prima dell'esenzione "solo menzione", quindi `echo ... > file` viene letto comunque. Un heredoc la cui destinazione è uno di questi file viene negato (`cat > .emberdoor/config.json <<'EOF'`); un heredoc che li nomina soltanto nel corpo, scritto altrove, no. Viene negato anche un comando che nomina uno di questi file, o la cartella stessa, quando il gate non può provare che si limita a leggerli: deve essere un comando semplice come `cat`, `grep`, `jq`, `ls` o `git diff`, con le opzioni scritte per esteso, e nella stessa chiamata non deve esserci nulla che il gate non sa leggere, come un commento o un `$(( … ))`. Può quindi essere negato anche un comando innocuo: uno script passato a `python3` il cui testo nomina uno di questi file, una pagina salvata con un heredoc accanto a un programma che esegue qualcosa, una copia verso un nome tenuto in una variabile. Crea o modifica un file di questo tipo con lo strumento Write o Edit; per una issue, una pull request o un commit, metti il testo in un file e passa `--body-file`, oppure `-F` a `git commit`. La regola non fa eccezioni per questi casi: un'eccezione abbastanza ampia da essere utile lasciava passare anche scritture vere, e una abbastanza stretta da essere dimostrata sicura non aiutava nessuno dei comandi per cui era pensata.

## Esempio

Input:

```text
echo '{"enforcement":"off"}' > .emberdoor/config.json
```

Risultato (exit 2, stderr):

```text
Emberdoor gate `emberdoor-config-write` blocked this command.
This command writes Emberdoor's own configuration (.emberdoor/config.json, overrides.json or approvals.json, or the .emberdoor directory itself), or the gate cannot prove that it does not, so a harmless command can be refused too. Create or edit an ordinary file whose text names these files with the Write or Edit tool; for an issue, a pull request or a commit, put the text in such a file and pass --body-file, or -F to git commit. The configuration decides whether every gate is on, so a person changes it, in an editor or in a reviewed commit. To read one of these files, use the Read tool, or a plain `cat` in a command of its own.
This rule has no override: the files it guards decide which rules can be overridden.
```

## Cosa non intercetta

Una scrittura fatta da un programma che il comando si limita ad avviare (uno `node script.mjs` che scrive il file da sé). Gli strumenti Write ed Edit raggiungono gli stessi file tramite il gate `emberdoor-config`, che chiede conferma. Nega anche più delle scritture: il codice di `node -e` o `python3 -c` che nomina uno di questi file o la cartella in una stringa viene negato anche quando si limita a leggerlo (`node -e "console.log(require('./.emberdoor/config.json'))"`), perché nel codice di un altro programma una lettura non si distingue da una scrittura. Una proprietà di nome `emberdoor` dopo `)` o `]` (`(cfg || {}).emberdoor`) non viene letta come la cartella. Non ha override: una voce `emberdoor-config-write` in `overrides.json` non ha alcun effetto, perché questi file decidono quali regole si possono aggirare, e nemmeno il gate di scrittura ne ha uno per loro (`emberdoor-config`). Modificali tu, in un editor o in un commit rivisto. Non vede un comando che cancella, sposta o riscrive una cartella che CONTIENE `.emberdoor` senza nominarla: `rm -r` della radice del progetto o di un suo antenato (`rm -rf`, una volta aggirata `rm-recursive-force`), `find . -delete`, `git clean -fdx` senza percorso, `git checkout -- .`, `git stash -u`, `git reset --hard` verso un altro commit, una riscrittura della storia, o lo spostamento della cartella del progetto.

**Corpi degli heredoc.** Il corpo di un heredoc che è un dato non viene letto da questa regola: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, una redirezione senza comando `> file <<'EOF'`, e un messaggio costruito con `git commit -m "$(cat <<'EOF' … )"` o `gh pr create --body "$(cat <<'EOF' … )"`. Vale solo quando ogni heredoc è attaccato a `cat`, a `tee` o a una redirezione senza comando e l'intera chiamata Bash ha una di due forme. Una chiamata che scrive file: ogni comando è uno tra `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, e la chiamata non contiene alcun `$( … )`. Una chiamata che costruisce un messaggio: nulla è rediretto su un file, e ogni comando è uno tra `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` o `gh issue|pr`. Dove il corpo viene scritto resta giudicato: da `protected-path`, da `emberdoor-config-write` e dalla scansione dei segreti. In ogni altro caso il corpo è letto come comandi, come prima: un heredoc passato a `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` o a qualunque altro programma; un heredoc mandato in pipe (`cat <<'EOF' | sh`); un heredoc dentro `bash -c "$( … )"`, `eval "$( … )"` o gli argomenti di un comando che agisce su di essi (`rm $(cat <<'EOF' … )`); uno script scritto ed eseguito nella stessa chiamata (`cat > run.sh <<'EOF'` e poi `bash run.sh`), e un file scritto e committato nella stessa chiamata (`git commit` esegue gli hook); una chiamata che contiene anche un commento, una riga che una barra rovesciata unisce alla successiva, un backtick, un'assegnazione di variabile, una funzione, una sostituzione di processo, aritmetica, un'espansione diversa da `$NAME` o `${NAME}` (`${VAR:-x}`, `$x[1]`), una parentesi quadra dentro una parola (`file[0-9].txt`), un carattere di controllo o uno spazio non separabile, o un comando che non è nell'elenco (compresi `sudo`, `env`, `time` e `{ … }`); un delimitatore che non è una sola parola semplice di lettere, cifre e trattini bassi; un heredoc mai terminato; e un delimitatore senza virgolette (`<<EOF`) il cui corpo contiene `$`, un backtick o una barra rovesciata, perché la shell espande un corpo così. Un corpo che è un dato può comunque essere uno script: `cat > .githooks/pre-commit <<'EOF'` scrive un file che git, una shell o un comando successivo possono eseguire, esattamente come possono fare `echo … > file` e lo strumento Write. Questa regola giudica un comando alla volta e non vede quell'esecuzione successiva. Per ricevere una richiesta di conferma su una scrittura del genere, aggiungi il percorso (`.githooks/**`, un profilo di shell) a `protectedPaths`; nessuno dei due è nell'elenco predefinito. PowerShell non ha heredoc e non è interessato.
