---
title: skill-shell-command
description: "Applica le regole Bash a un comando di shell che una skill inietta mentre si carica."
sidebar:
  order: 12
last_reviewed: "2026-12-25"
---

Applica le regole Bash a un comando di shell che una skill inietta mentre si carica.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny con `gate` e con `warn` |
| Id di override | same id as the rule that fired (`emberdoor-config-write` has none) |

## Quando scatta

Su `PreSkillShellCommand` (Claude Code 2.1.332 e successivi), matcher `Bash` o `PowerShell`: stesso script e stesse regole del gate PreToolUse, perché PreToolUse non vede mai `` !`cmd` `` né un blocco ```!. L'id del gate nella metrica e nell'override è la regola scattata (per esempio `rm-recursive-force`); il messaggio aggiunge il nome della skill, tagliato a 80 caratteri di `[\w:.-]`.

## Esempio

Input:

```text
rm -rf build   (injected by skill "cleanup")
```

Risultato (exit 2, stderr):

```text
Emberdoor gate `rm-recursive-force` blocked a shell command that skill `cleanup` injected while loading.
Recursive forced delete. Delete specific paths, or move them to a scratch directory first.

If it is genuinely required, add an override to `.emberdoor/overrides.json`:
{"overrides":[{"gate":"rm-recursive-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
```

## Cosa non intercetta

Può negare ma mai chiedere: con `enforcement: "warn"` le regole chiederebbero su PreToolUse, ma qui Claude Code tratta `ask` come deny, e il messaggio dice che è un deny. I comandi che una skill esegue più tardi con lo strumento Bash passano dal gate PreToolUse.

**Corpi degli heredoc.** Il corpo di un heredoc che è un dato non viene letto da questa regola: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, una redirezione senza comando `> file <<'EOF'`, e un messaggio costruito con `git commit -m "$(cat <<'EOF' … )"` o `gh pr create --body "$(cat <<'EOF' … )"`. Vale solo quando ogni heredoc è attaccato a `cat`, a `tee` o a una redirezione senza comando e l'intera chiamata Bash ha una di due forme. Una chiamata che scrive file: ogni comando è uno tra `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, e la chiamata non contiene alcun `$( … )`. Una chiamata che costruisce un messaggio: nulla è rediretto su un file, e ogni comando è uno tra `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` o `gh issue|pr`. Dove il corpo viene scritto resta giudicato: da `protected-path`, da `emberdoor-config-write` e dalla scansione dei segreti. In ogni altro caso il corpo è letto come comandi, come prima: un heredoc passato a `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` o a qualunque altro programma; un heredoc mandato in pipe (`cat <<'EOF' | sh`); un heredoc dentro `bash -c "$( … )"`, `eval "$( … )"` o gli argomenti di un comando che agisce su di essi (`rm $(cat <<'EOF' … )`); uno script scritto ed eseguito nella stessa chiamata (`cat > run.sh <<'EOF'` e poi `bash run.sh`), e un file scritto e committato nella stessa chiamata (`git commit` esegue gli hook); una chiamata che contiene anche un commento, una riga che una barra rovesciata unisce alla successiva, un backtick, un'assegnazione di variabile, una funzione, una sostituzione di processo, aritmetica, un'espansione diversa da `$NAME` o `${NAME}` (`${VAR:-x}`, `$x[1]`), una parentesi quadra dentro una parola (`file[0-9].txt`), un carattere di controllo o uno spazio non separabile, o un comando che non è nell'elenco (compresi `sudo`, `env`, `time` e `{ … }`); un delimitatore che non è una sola parola semplice di lettere, cifre e trattini bassi; un heredoc mai terminato; e un delimitatore senza virgolette (`<<EOF`) il cui corpo contiene `$`, un backtick o una barra rovesciata, perché la shell espande un corpo così. Un corpo che è un dato può comunque essere uno script: `cat > .githooks/pre-commit <<'EOF'` scrive un file che git, una shell o un comando successivo possono eseguire, esattamente come possono fare `echo … > file` e lo strumento Write. Questa regola giudica un comando alla volta e non vede quell'esecuzione successiva. Per ricevere una richiesta di conferma su una scrittura del genere, aggiungi il percorso (`.githooks/**`, un profilo di shell) a `protectedPaths`; nessuno dei due è nell'elenco predefinito. PowerShell non ha heredoc e non è interessato.
