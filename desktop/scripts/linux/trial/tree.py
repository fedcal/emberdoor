#!/usr/bin/env python3
"""What the window says to assistive technology, and clicks on it: the same tree a screen reader reads.
   tree.py list            every named or pressable thing on the screen
   tree.py click NAME [N]  a real click (xdotool) in the middle of the N-th thing whose name has NAME
   tree.py wait NAME       until something with NAME is there (20 s)"""
import subprocess, sys, time
import gi
gi.require_version('Atspi', '2.0')
from gi.repository import Atspi

def walk(node, depth=0):
    if node is None or depth > 60:
        return
    yield node
    try:
        for i in range(node.get_child_count()):
            yield from walk(node.get_child_at_index(i), depth + 1)
    except Exception:
        return

def things():
    Atspi.get_desktop(0).clear_cache()
    for node in walk(Atspi.get_desktop(0)):
        try:
            name = node.get_name() or ''
            if not name and node.get_role_name() in ('static', 'label'):
                text = node.get_text_iface()
                name = Atspi.Text.get_text(node, 0, -1) if text else ''
            box = node.get_component_iface() and node.get_extents(Atspi.CoordType.SCREEN)
            showing = node.get_state_set().contains(Atspi.StateType.SHOWING)
            if name and box and showing:
                yield node.get_role_name(), name, box
        except Exception:
            continue

def found(name):
    all_ = list(things())
    exact = [t for t in all_ if t[1] == name]
    return exact or [t for t in all_ if name.lower() in t[1].lower()]

what = sys.argv[1]
if what == 'list':
    for role, name, box in things():
        print(f'{role:14} {box.x:5} {box.y:5} {box.width:5} {box.height:4}  {name[:150]}')
    sys.exit(0)
until = time.time() + 20
while True:
    hits = found(sys.argv[2])
    if hits:
        break
    if time.time() > until:
        sys.exit(f'not on the screen: {sys.argv[2]}')
    time.sleep(0.5)
if what == 'click':
    order = {'push button': 0, 'button': 0, 'link': 0, 'radio button': 0, 'entry': 0, 'check box': 0, 'toggle button': 0, 'menu item': 0}
    hits.sort(key=lambda t: order.get(t[0], 1))
    _, _, box = hits[int(sys.argv[3]) if len(sys.argv) > 3 else 0]
    subprocess.run(['xdotool', 'mousemove', str(box.x + box.width // 2), str(box.y + box.height // 2), 'click', '1'], check=True)
    time.sleep(1)
