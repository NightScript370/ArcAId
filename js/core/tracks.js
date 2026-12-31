// Original music as data. Bars are 16 steps. `lead` and `bass` characters are
// scale degrees in base 36 (0 = root, 7 = an octave up); '.' holds or rests.
// `bass` is relative to the bar's chord, `lead` to the key.
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

export const TRACKS = {
  menu: {
    bpm: 116, root: 57, scale: 'minor', chords: [0, 5, 2, 6], pad: true, arp: true,
    bass: '0..0..0.7..0..4.',
    lead: ['7...9.b...9.7...', 'c...b.9...7.5...', '9...b.d...b.9...', '8...6.8.b.......'],
    kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'x.xxx.xxx.xxx.xx',
  },
  snake: {
    bpm: 126, root: 55, scale: 'dorian', chords: [0, 0, 3, 0], arp: false, pad: true,
    bass: '0.7.0.7.4.0.4.7.',
    lead: ['7.7.9...7.5.4...', '4.5.7...9.7.5...', 'a.a.b...a.9.7...', '7.5.4.2.0.......'],
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx',
  },
  breakout: {
    bpm: 134, root: 60, scale: 'major', chords: [0, 4, 5, 3], arp: true, pad: true,
    bass: '0.0.7.0.0.0.7.4.',
    lead: ['4...7...9.7.4...', '6...8...b.8.6...', '7...9...c.b.9...', 'a.9.7.5.4.......'],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
  },
  splat: {
    bpm: 140, root: 62, scale: 'major', chords: [0, 3, 0, 4], arp: false, pad: false,
    bass: '0...4...0...4.4.',
    lead: ['7.9.b...9.7.4...', 'a.c.a...7.5.3...', '7.9.b...e...b...', 'b.a.9.8.6...8...'],
    kick: 'x.......x.......', snare: '....x.......x.x.', hat: 'x.x.x.x.x.x.x.x.',
  },
  asteroids: {
    bpm: 104, root: 52, scale: 'minor', chords: [0, 0, 5, 6], arp: true, pad: true,
    bass: '0.0.0.0.0.0.0.0.',
    lead: ['e.......b.......', 'd.......b...9...', 'c.......9.......', 'b...d...f.......'],
    kick: 'x.....x.....x...', snare: '........x.......', hat: '..x...x...x...x.',
  },
  missile: {
    bpm: 122, root: 50, scale: 'minor', chords: [0, 6, 5, 4], arp: false, pad: true,
    bass: '0.00.00.0.00.07.',
    lead: ['b.b.b...9...7...', '6.6.6...8...a...', '9.9.9...7...5...', '8...b...8.6.4...'],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x.xx', hat: 'x.x.x.x.x.x.x.x.',
  },
  imitation: {
    bpm: 88, root: 56, scale: 'dorian', chords: [0, 3, 1, 4], arp: true, pad: true,
    bass: '0.....0...4.....',
    lead: ['........7...9...', 'a.......9.......', '........8...a...', 'b...............'],
    kick: 'x.........x.....', snare: '....x.......x...', hat: 'x...x...x...x...',
  },
  chonk: {
    bpm: 130, root: 53, scale: 'major', chords: [0, 5, 3, 4], arp: false, pad: false,
    bass: '0..0..4.7..4..0.',
    lead: ['7..7..9.b..9..7.', '9..9..b.c..b..9.', 'a..a..c.e..c..a.', 'b..a..9.8.......'],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: '..x...x...x...x.',
  },
};
