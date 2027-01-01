"""Where a label of the page is, read from the screen: `find.py <label>` prints "x y", its centre, scrolling down
until it is there. The app takes no option at its start and tells no tool its controls, so the label is read as a
person reads it. `<label> (required)` counts as the label; a longer sentence that holds the words does not, but with
`<first words>...` a line that begins with them does: a sentence is cut where the page wraps it. The
sidebar and the bars are left out. Exit 1: it is not on the page from here down."""
import subprocess
import sys
import time

LEFT, TOP, WIDTH, HEIGHT = 255, 78, 1008, 734  # the page, on the trial's screen
SCALE = 2
GAP = 30 * SCALE  # words further apart than this are two things, side by side


def run(*command, data=None):
    return subprocess.run(command, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True).stdout


def boxes(image):
    """The main buttons: where the screen is much more red than blue, as `(x, y, width, height)`."""
    run('convert', 'png:-', '/tmp/page.png', data=image)
    said = run('convert', '(', '/tmp/page.png', '-channel', 'R', '-separate', ')', '(', '/tmp/page.png', '-channel', 'B', '-separate', ')',
               '-compose', 'minus_src', '-composite', '-threshold', '30%', '-define', 'connected-components:verbose=true',
               '-define', 'connected-components:area-threshold=1500', '-connected-components', '8', 'null:')
    for line in said.decode().splitlines()[1:]:
        cells = line.split()
        if len(cells) >= 5 and cells[4] in ('gray(255)', 'srgb(255,255,255)'):
            size, x, y = cells[1].split('+')
            w, h = size.split('x')
            yield int(x), int(y), int(w), int(h)


def read(image, change, mode, left=0, top=0):
    said = run('tesseract', 'stdin', 'stdout', '--psm', mode, 'tsv', data=run('convert', 'png:-', *change, '-resize', f'{SCALE * 100}%', 'png:-', data=image))
    for row in said.decode().splitlines()[1:]:
        cells = row.split('\t')
        if len(cells) == 12 and cells[11].strip():
            x, y, w, h = (int(cell) for cell in cells[6:10])
            yield x + left * SCALE, y + top * SCALE, w, h, cells[11].strip()


# Dark letters on light, light letters on a dark ground, and then the white letters of each main button, cut out.
def readings():
    image = run('import', '-window', 'root', '-crop', f'{WIDTH}x{HEIGHT}+{LEFT}+{TOP}', '+repage', 'png:-')
    yield read(image, ['-colorspace', 'Gray'], '11')
    yield read(image, ['-colorspace', 'Gray', '-negate'], '11')
    for x, y, w, h in boxes(image):
        yield read(image, ['-crop', f'{w - 8}x{h - 8}+{x + 4}+{y + 4}', '+repage', '-colorspace', 'Gray', '-negate'], '7', x + 4, y + 4)


def phrases(found):
    """The groups of words that stand side by side."""
    rows = []
    for word in sorted(found, key=lambda one: (one[1] + one[3] / 2, one[0])):
        middle = word[1] + word[3] / 2
        if rows and abs(middle - rows[-1][0]) <= 8 * SCALE:
            rows[-1][1].append(word)
        else:
            rows.append((middle, [word]))
    for _, row in rows:
        group = []
        for word in sorted(row):
            if group and word[0] - (group[-1][0] + group[-1][2]) > GAP:
                yield group
                group = []
            group.append(word)
        yield group


def joined(group):
    left, top = group[0][0], min(word[1] for word in group)
    width = group[-1][0] + group[-1][2] - left
    return left, top, width, max(word[1] + word[3] for word in group) - top, ' '.join(word[4] for word in group)


def plain(text):
    return ''.join(letter for letter in text.lower() if letter.isalnum())


CIRCLES = ('O', 'o', '0')  # the circle of a choice, as it is read: a word of its own, or stuck to the label


def pieces(group):
    """A phrase whole, and what stands between the circles and bars in it: choices side by side read as one line."""
    yield group
    piece = []
    for word in group:
        if word[4] in CIRCLES or not plain(word[4]):
            if piece:
                yield piece
            piece = []
        else:
            piece.append(word)
    if piece:
        yield piece


def match(group, wanted, begins):
    for piece in pieces(group):
        x, y, w, h, text = joined(piece)
        if plain(text) in wanted or (text[:1] in CIRCLES and plain(text[1:]) in wanted) or (begins and plain(text).startswith(begins)):
            return x, y, w, h
    return None


def here(wanted, begins):
    # Each reading misses some of what the others find.
    for found in readings():
        for group in phrases(found):
            found = match(group, wanted, begins)
            if found:
                x, y, w, h = found
                return LEFT + (x + w // 2) // SCALE, TOP + (y + h // 2) // SCALE
    return None


def page():
    return run('import', '-window', 'root', '-crop', f'{WIDTH}x{HEIGHT}+{LEFT}+{TOP}', 'rgb:-')


def scroll(button, times):
    run('xdotool', 'mousemove', '600', '500')
    run('xdotool', 'click', '--repeat', str(times), '--delay', '60', button)
    time.sleep(1.5)


def main(label):
    wanted = {plain(label), plain(label + ' (required)')}
    begins = plain(label) if label.endswith('...') else None
    # From where the page is down to its end, then once from its top.
    for from_top in (False, True):
        if from_top:
            scroll('4', 80)
        before = None
        for _ in range(60):
            seen = page()
            if seen == before:
                break
            where = here(wanted, begins)
            if where:
                print(*where)
                return 0
            before = seen
            scroll('5', 3)
    return 1


sys.exit(main(sys.argv[1]))
