/** Commands of any length, for the tests of how the work of a reader grows: by time (authorization-long) and by count (reader-work). */

export const long = (unit, length) => {
  let text = '';
  for (let i = 0; text.length < length; i += 1) text += typeof unit === 'function' ? unit(i) : unit;
  return `${text}\nls src/nmap`;
};
/** Each of these once took time that grew with the square of the length, or could: a join, a slice or a search of the whole text in a loop. */
const UNITS = {
  'case and $( )': 'case x in x) echo $(ls a);; esac\n', 'case inside one $( )': 'x) ls a;; ', 'patterns of case': 'x) echo a;;\n', 'functions': 'f() { ls; }\n', 'arrays': 'a=(x y z)\n', 'open arithmetic': 'echo $((1 + a[0]) \n', 'many $( )': 'echo $(ls a)\n',
  'assignments': (i) => `VAR${i}=value; echo $VAR${i}\n`, 'heredocs': "cat <<'E'\nls a\nE\n", 'pipes into a shell': 'echo a | cat | sh\n', 'texts for a shell': 'sh -c "ls a"\n', 'process substitutions': 'tee >(cat)\n', 'dd': 'dd ', 'files copied': 'echo a > b; cp b c\n', 'echo options': '-n ',
  // Each pattern of the reader, against the word or the text that makes a careless one start again at every character.
  'a letter that is not there': { of: (n) => `docker run -${'i'.repeat(n)}! a` }, 'colons of an image': { of: (n) => `docker run ${':'.repeat(n)}/a nmap` }, 'at signs of an image': { of: (n) => `docker run '${'@'.repeat(n)}\na' nmap` },
  'dots of a path': { of: (n) => `nmap http://192.0.2.5/${'.'.repeat(n)}a` }, 'slashes of a path': { of: (n) => `nikto -h http://192.0.2.5${'/a'.repeat(n / 4)}${'/'.repeat(n / 2)}a` }, 'an address of another kind': { of: (n) => `nmap 'ftp://a${':'.repeat(n)}\n'` },
  'options of a shell': { of: (n) => `sh -${'c'.repeat(n)}` }, 'options of a language': { of: (n) => `python3 -${'c'.repeat(n)}` }, 'options of script': { of: (n) => `script -${'c'.repeat(n)}` },
  'line breaks in $( ) beside a case': { of: (n) => `case x in x) echo $(${'\n'.repeat(n)}ls);; esac` }, 'blanks in $( ) beside a case': { of: (n) => `case x in x) echo $(ls;${' '.repeat(n)}ls);; esac` },
  'a pattern of many in': { of: (n) => `case x in ${'in '.repeat(n / 3)}) ls;; esac` }, 'a pattern of many in, no sign before it': { of: (n) => `${'in '.repeat(n / 3)}) ls` }, 'one line, then closed brackets': { of: (n) => `echo ${'a'.repeat(n / 2)}${')'.repeat(n / 2)}` },
  'a long literal, then functions': { of: (n) => `echo $'${'a'.repeat(n / 2)}' ${'f()'.repeat(n / 6)}` }, 'pipes to a quoted path': { of: (n) => `awk '${'|"////////'.repeat(n / 10)}'` }, 'open(': { of: (n) => `perl -e '${'open('.repeat(n / 5)}'` },
  'code': `python3 -c 'print(1)'\n`, 'one long word': 'aproxy', 'xargs': 'ls | xargs -n1 echo a\n', 'find': 'find . -exec ls {} \\; ', 'quotes': `echo "it's" 'a b'\n`,
};
/** A name, and the command of about `n` characters. */
export const SHAPES = Object.fromEntries(Object.entries(UNITS).map(([name, unit]) => [name, name === 'case inside one $( )' ? (n) => `echo $(case x in ${long(unit, n).replace('\nls src/nmap', '')} esac)\nls src/nmap` : (n) => (unit.of ? `${unit.of(n)}\nls src/nmap` : long(unit, n))]));

/** Heredocs that stand in the bodies of others, or never end: read again at every depth, they took time by the square. */
const HEREDOCS = {
  'heredocs without quotes': 'cat <<E\nls $(ls b) a\nE\n', 'heredocs for a shell': "sh <<'E'\nls a\nE\n", 'heredocs with tabs': "cat <<-'E'\n\tls a\n\tE\n", 'heredocs of different words': (i) => `cat <<'E${i}'\nls a\nE${i}\n`,
  'heredocs that never end': "cat <<'E'\nls a\n", 'one long heredoc': { of: (n) => `cat <<'E'\n${'ls a\n'.repeat(n / 5)}E` }, 'many heredocs of one line': { of: (n) => `cat ${"<<'E' ".repeat(n / 14)}\n${'a\nE\n'.repeat(n / 14)}` },
  'heredocs one in the other': { of: (n) => { const all = Array.from({ length: Math.floor(n / 24) }, (_, i) => i); return `${all.map((i) => `cat <<'E${i}'\n`).join('')}ls a\n${all.reverse().map((i) => `E${i}\n`).join('')}`; } },
  'heredocs one in the other, without quotes': { of: (n) => { const all = Array.from({ length: Math.floor(n / 24) }, (_, i) => i); return `${all.map((i) => `cat <<E${i}\n`).join('')}echo \\\\\\\\$a\n${all.reverse().map((i) => `E${i}\n`).join('')}`; } },
};
const asText = (unit) => (n) => (unit.of ? `${unit.of(n)}\nls src/nmap` : long(unit, n));
/** Each with the ends of line of Windows too: then no line is the end word. */
export const HEREDOC_SHAPES = Object.fromEntries(Object.entries({ heredocs: UNITS.heredocs, ...HEREDOCS }).flatMap(([name, unit]) => [[name, asText(unit)], [`${name}, CRLF`, (n) => asText(unit)(n).replaceAll('\n', '\r\n')]]));
/** One line of many signs, for the patterns that look for a program before or behind a heredoc. */
export const ONE_LINE = Object.fromEntries(Object.entries({ pipes: '|a', 'pipes to a folder': '|a/', semicolons: 'a;', brackets: '(a', shells: 'sh ', 'shells and semicolons': 'sh;', blanks: ' ', heredocs: "<<'E' " }).flatMap(([name, unit]) => [[`${name} behind`, (n) => `cat <<E ${unit.repeat(n / unit.length)}\na\nE`], [`${name} before`, (n) => `${unit.repeat(n / unit.length)} cat <<<E\na\nE`]]));
