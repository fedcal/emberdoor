#!/usr/bin/env bash
# In the container: open the installed app, open a project and press the button of the checks, with real mouse and
# keyboard events. A picture of every step goes to /out/<project>/.  press.sh [progetto-di-esempio|progetto-pronto]
set -uo pipefail
. /tmp/session.env
project=${1:-progetto-di-esempio}
mkdir -p "/out/$project"
shot() { import -window root "/out/$project/$1.png"; echo "picture $project/$1"; }
press() {
  local where
  where=$(python3 /usr/local/lib/find.py "$1") || { echo "FAIL no '$1' on the screen"; shot missing; exit 1; }
  shot "$2"
  # shellcheck disable=SC2086
  xdotool mousemove $where click 1; sleep "$3"
}
pkill -f '[/]opt/emberdoor/' && sleep 2
rm -rf "$HOME/.config/dev.federicocalo.emberdoor"
# As a menu entry starts it: from a desktop that did not read the person's profile, so without ~/.local/bin.
emberdoor > "/out/$project/app.log" 2>&1 &
sleep "${WAIT_OPEN:-10}"
press 'Apri la cartella di un progetto' 01-aperta 4
shot 02-scelta-cartella
# The folder chooser: the place typed by its keys.
xdotool key ctrl+l; xdotool type --delay 60 "$HOME/$project"; sleep 1; shot 03-cartella-scritta
xdotool key Return; sleep "${WAIT_PROJECT:-12}"; shot 04-progetto-aperto
pgrep -f '[/]opt/emberdoor/' > /dev/null || { echo 'FAIL the app is gone after the folder chooser'; exit 1; }
press 'Esegui i controlli' 05-prima-del-pulsante "${WAIT_CHECKS:-20}"
shot 06-risultato
n=7
for _ in 1 2 3 4; do xdotool mousemove 600 500 click --repeat 5 --delay 80 5; sleep 2; shot "0$n-risultato-sotto"; n=$((n + 1)); done
cp "$HOME/.config/dev.federicocalo.emberdoor/log.json" "/out/$project/log.json" 2>/dev/null
echo "files left in the project: $(git -C "$HOME/$project" status --porcelain | wc -l)"
