#!/usr/bin/env bash
# In the container: open the installed app, open the example project and press the button of the checks, with real
# mouse and keyboard events. A picture of every step goes to /out. The clicks of the folder chooser are by position,
# for 1280x900: LOOK AT THE PICTURES.
set -uo pipefail
. /tmp/session.env
k() { xdotool mousemove "$1" "$2" click 1; sleep "${3:-2}"; }
shot() { import -window root "/out/$1.png"; echo "picture $1"; }
press() { local where; where=$(python3 /usr/local/lib/find.py "$1") || { echo "FAIL no '$1' on the screen"; shot "missing"; exit 1; }; shot "$2"; k $where "${3:-3}"; }
pkill -f '[/]opt/emberdoor/' && sleep 2
rm -rf "$HOME/.config/dev.federicocalo.emberdoor"
# As a menu entry starts it: from a desktop that did not read the person's profile.
emberdoor > /out/app.log 2>&1 &
sleep "${WAIT_OPEN:-10}"; shot 01-aperta
k 416 364 4; shot 02-scelta-cartella
k "${ROW_X:-323}" "${ROW_Y:-122}" 1; shot 03-cartella-scelta
k 1152 837 "${WAIT_PROJECT:-10}"; shot 04-progetto-aperto
pgrep -f '[/]opt/emberdoor/' > /dev/null || { echo 'FAIL the app is gone after the folder chooser'; exit 1; }
press 'Esegui i controlli' 05-prima-del-pulsante "${WAIT_CHECKS:-20}"
shot 06-risultato
for n in 07 08 09; do xdotool mousemove 600 500 click --repeat 5 --delay 60 5; sleep 2; shot "$n-risultato-sotto"; done
cp "$HOME/.config/dev.federicocalo.emberdoor/log.json" /out/log.json 2>/dev/null
echo "files left in the project: $(git -C "$HOME/progetto-di-esempio" status --porcelain | wc -l)"
