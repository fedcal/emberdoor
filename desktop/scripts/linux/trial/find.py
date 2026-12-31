"""Where a label of the page is, read from the screen: `find.py <label>` prints "x y", its centre, scrolling down
until it is there. The app takes no option at its start and tells no tool its controls, so the label is read as a
person reads it. `<label> (required)` counts as the label; a longer sentence that holds the words does not. The
sidebar and the bars are left out. Exit 1: it is not on the page from here down."""
import subprocess
import sys
import time

LEFT, TOP, WIDTH, HEIGHT = 255, 78, 1008, 734  # the page, on the trial's screen
SCALE = 2
GAP = 30 * SCALE  # words further apart than this are two things, side by side


def run(*command, data=None):
    return subprocess.run(command, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True).stdout


def words(negate):
    image = run('import', '-window', 'root', '-crop', f'{WIDTH}x{HEIGHT}+{LEFT}+{TOP}', 'png:-')
    change = ['-colorspace', 'Gray', '-resize', f'{SCALE * 100}%'] + (['-negate'] if negate else [])
    read = run('tesseract', 'stdin', 'stdout', '--psm', '11', 'tsv', data=run('convert', 'png:-', *change, 'png:-', data=image))
    for row in read.decode().splitlines()[1:]:
        cells = row.split('\t')
        if len(cells) == 12 and cells[11].strip():
            x, y, w, h = (int(cell) for cell in cells[6:10])
            yield x, y, w, h, cells[11].strip()


def phrases(found):
    """The words that stand side by side, as `(x, y, width, height, text)`."""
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
                yield joined(group)
                group = []
            group.append(word)
        yield joined(group)


def joined(group):
    left, top = group[0][0], min(word[1] for word in group)
    width = group[-1][0] + group[-1][2] - left
    return left, top, width, max(word[1] + word[3] for word in group) - top, ' '.join(word[4] for word in group)


def plain(text):
    return ''.join(letter for letter in text.lower() if letter.isalnum())


def main(label):
    wanted = {plain(label), plain(label + ' (required)')}
    for _ in range(30):
        # Dark letters on light, then light letters on a button: each reading misses some of the other.
        for negate in (False, True):
            for x, y, w, h, text in phrases(words(negate)):
                if plain(text) in wanted:
                    print(LEFT + (x + w // 2) // SCALE, TOP + (y + h // 2) // SCALE)
                    return 0
        run('xdotool', 'mousemove', '600', '500')
        run('xdotool', 'click', '--repeat', '5', '--delay', '60', '5')
        time.sleep(1.5)
    return 1


sys.exit(main(sys.argv[1]))
