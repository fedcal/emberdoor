#!/usr/bin/env bash
# The desktop nobody sees: a display, a window manager and a session bus. It stays up until the container is stopped.
# A container that was stopped keeps the lock of its display.
rm -f /tmp/.X99-lock /tmp/.X11-unix/X99
Xvfb :99 -screen 0 "${SCREEN:-1280x900x24}" -nolisten tcp > /tmp/xvfb.log 2>&1 &
sleep 2
eval "$(dbus-launch --sh-syntax)"
echo "export DBUS_SESSION_BUS_ADDRESS='$DBUS_SESSION_BUS_ADDRESS'" > /tmp/session.env
openbox > /tmp/openbox.log 2>&1 &
wait
