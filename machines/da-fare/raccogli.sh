#!/usr/bin/env bash
# Raccoglie i dati tecnici della prova. Legge soltanto. Il nome utente e la cartella personale non vengono scritti.
me=$(id -un)
{
  echo "== Sistema"
  . /etc/os-release && echo "$PRETTY_NAME"
  uname -rm
  echo "Sessione: ${XDG_SESSION_TYPE:-non nota}, desktop: ${XDG_CURRENT_DESKTOP:-non noto}"
  echo "== Pacchetto"
  dpkg-query -W emberdoor || echo "emberdoor non è installato"
  ls -l /opt/emberdoor/chrome-sandbox | cut -c1-10
  ls /usr/share/applications | grep -i emberdoor || echo "nessuna voce nel menu"
  echo "== Programmi"
  for p in claude node git gh; do
    if command -v "$p" >/dev/null; then echo "$p: $("$p" --version </dev/null | head -n 1)"; else echo "$p: non c'è"; fi
  done
  echo "== Prova 2: protezione della pagina (serve l'app aperta)"
  found=0
  for p in $(pgrep -f 'emberdoor.*--type=renderer'); do found=1; grep '^Seccomp:' "/proc/$p/status"; done
  [ "$found" = 1 ] || echo "l'app non è aperta: aprila e ripeti"
  echo "== Prova 3: controllo automatico"
  timeout 90 /opt/emberdoor/Emberdoor --self-check </dev/null
  echo "uscita: $?"
} 2>&1 | HIDE_HOME="$HOME" HIDE_ME="$me" awk '
  function hide(s, from, to,   i, out) { if (from == "") return s; out = ""; while ((i = index(s, from)) > 0) { out = out substr(s, 1, i - 1) to; s = substr(s, i + length(from)) } return out s }
  { print hide(hide($0, ENVIRON["HIDE_HOME"], "~"), ENVIRON["HIDE_ME"], "UTENTE") }'
