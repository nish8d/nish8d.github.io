// Meowch's moves: what each action looks like. Plain data and small functions of time, no DOM.
// pet.js plays them. Units are cat pixels: x from the cat's back edge (it faces right, 16 wide),
// y up from the floor. pet.js mirrors everything when the cat faces left.
//
// A move: { id, ms, say, pose(t) -> sprite name, lift(t) -> hop height, prop(t, room) -> what's next to the cat,
//   face: 'right' | 'bowl' (side with room for a bowl) | 'roomy' (side with most room),
//   events: [[ms, 'say' | 'hearts' | 'sparks'], ...], end: ['say', 'hearts'], spin(t) -> true to turn around,
//   headroom: rows to keep free under the speech bubble,
//   chase: [{ at, until, to }] runs, `to` as a share of the free room }
(function (P) {
  const HAND = ['.####..', '######.', '#######', '.#.#.#.', '.#.#.#.'];
  const PALM = ['.#.#.#', '.#.#.#', '.#####', '######', '.#####', '..####', '..###.']; // fingers up, thumb toward the cat
  const SCRATCH = ['..####', '.#####', '##.###', '.#####', '##.###', '...##.']; // hand from the front, fingers toward the cat
  const BOWL = [['.#.##.#.', '#.####.#', '.######.', '..####..'], ['........', '#.#.##.#', '.######.', '..####..'], ['........', '#......#', '.######.', '..####..']];
  const MILK = [['#wwwwww#', '########', '.######.'], ['#.wwww.#', '########', '.######.'], ['#......#', '########', '.######.']]; // w = milk
  const FISH = ['..###..#', '.######.', '##.####.', '.######.', '..###..#'];
  const BONES = ['.#.#.#..#', '##.#.#.#.', '#########', '##.#.#.#.', '.#.#.#..#'];
  const YARN = [['.###.', '#.##.', '##.##', '.##.#', '.###.'], ['.###.', '##.##', '#.#.#', '##.##', '.###.'], ['.###.', '.##.#', '##.##', '#.##.', '.###.']];
  const DOT = ['##', '##'];

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const between = (a, b, k) => a + (b - a) * clamp01(k);
  const flip = (t, ms, a, b) => (Math.floor(t / ms) % 2 ? b : a);
  const hop = (t, start, ms, height) => (t < start || t > start + ms ? 0 : Math.sin(((t - start) / ms) * Math.PI) * height);

  P.MOVES = {
    pet: [
      {
        id: 'stroke', ms: 2400, say: 'purr', events: [[700, 'hearts']], end: ['say'],
        pose: () => 'happy',
        prop(t) { // hand comes down, strokes, goes up
          const lift = clamp01((t - 2100) / 300);
          return { rows: HAND, tone: 'hand', x: 9.5 + Math.sin(t / 140) * 2.5, y: 11 + (1 - clamp01(t / 300) + lift) * 6, alpha: 1 - lift };
        },
      },
      {
        id: 'belly', ms: 3200, say: 'prrrrrr', events: [[1000, 'hearts']], end: ['say'],
        pose: (t) => (t < 250 || t > 3000 ? 'happy' : t < 500 ? 'sleep' : flip(t, 230, 'belly1', 'belly2')), // rolls over, paws in the air
        prop(t) {
          if (t < 350) return null;
          const lift = clamp01((t - 2700) / 300);
          return { rows: HAND, tone: 'hand', x: 1.5 + Math.sin(t / 120) * 1.8, y: 5 + (1 - clamp01((t - 350) / 300) + lift) * 6, alpha: 1 - lift };
        },
      },
      {
        id: 'chin', ms: 2600, say: 'right there...', face: 'bowl', events: [[900, 'hearts']], end: ['say'],
        pose: () => 'happy',
        lift: (t) => (t > 400 && t < 2200 ? flip(t, 300, 0, 0.5) : 0), // leans into it
        prop(t) {
          const away = 1 - clamp01(t / 350) + clamp01((t - 2250) / 350);
          return { rows: SCRATCH, tone: 'hand', x: 14.5 + away * 5 + Math.sin(t / 45) * 0.6, y: 4, alpha: 1 - clamp01((t - 2250) / 350) };
        },
      },
    ],

    feed: [
      {
        id: 'kibble', ms: 3200, say: 'nom!', face: 'bowl', end: ['say', 'hearts'],
        pose: (t) => (t > 300 && t < 2700 ? flip(t, 260, 'sit', 'eat') : 'sit'),
        prop: (t) => ({ rows: BOWL[t < 1040 ? 0 : t < 2080 ? 1 : 2], tone: 'bowl', x: 15, y: 0, alpha: 1 }),
      },
      {
        id: 'fish', ms: 3300, say: 'crunch!', face: 'bowl', events: [[900, 'sparks']], end: ['say', 'hearts'],
        pose: (t) => (t < 450 ? 'sit' : t < 1050 ? 'walk1' : t < 1300 ? 'sit' : t < 2700 ? flip(t, 190, 'sit', 'eat') : 'happy'),
        lift: (t) => hop(t, 450, 600, 5), // leaps for it
        prop(t) {
          if (t < 750) { const k = t / 750; return { rows: FISH, tone: 'hand', x: between(20, 14, k), y: 5 + Math.sin(k * Math.PI * 0.75) * 7, alpha: clamp01(t / 150) }; }
          if (t < 1300) return { rows: FISH, tone: 'hand', x: 14, y: 5 + hop(t, 450, 600, 5), alpha: 1 };
          if (t < 2000) return { rows: FISH, tone: 'hand', x: 15, y: 0, alpha: 1 };
          return { rows: BONES, tone: 'hand', x: 15, y: 0, alpha: 1 - clamp01((t - 3000) / 300) };
        },
      },
      {
        id: 'milk', ms: 3200, say: 'slurp!', face: 'bowl', end: ['say', 'hearts'],
        pose: (t) => (t < 350 || t > 2800 ? 'sit' : t % 900 < 180 ? 'sit' : 'eat'), // long laps, short breaks
        prop: (t) => ({ rows: MILK[t < 1200 ? 0 : t < 2300 ? 1 : 2], tone: 'bowl', x: 15, y: 0, alpha: 1 }),
      },
    ],

    play: [
      {
        id: 'highfive', ms: 2200, say: 'high five!', face: 'right', events: [[650, 'sparks'], [1100, 'say']], end: ['hearts'],
        pose: (t) => (t < 350 ? 'sit' : t < 1500 ? 'hi5' : 'happy'),
        prop(t) { // hand slides in, taps the raised paw, then backs off and fades
          if (t > 1500) return null;
          const gap = t < 650 ? (1 - t / 650) * 10 : t < 1100 ? 0 : ((t - 1100) / 400) * 10;
          return { rows: PALM, tone: 'hand', x: 16 + gap, y: 4, alpha: Math.min(clamp01(t / 200), 1 - clamp01((t - 1100) / 400)) };
        },
      },
      {
        id: 'yarn', ms: 3900, say: 'mine!', face: 'roomy', events: [[700, 'sparks'], [1900, 'sparks'], [3100, 'say']], end: ['hearts'],
        // The ball rolls in, gets batted away twice, and the third time it's caught.
        pose(t) {
          for (const hit of [700, 1900]) if (t > hit - 260 && t < hit + 260) return t < hit ? 'hi5' : 'wave2';
          return t > 3000 ? 'happy' : 'sit';
        },
        lift: (t) => hop(t, 2750, 300, 3),
        prop(t, room) {
          const near = 15, far = 15 + Math.max(4, Math.min(20, room - 6));
          const legs = [[0, 700, far, near], [700, 1300, near, far], [1300, 1900, far, near], [1900, 2450, near, far], [2450, 3000, far, near]];
          const leg = legs.find((l) => t < l[1]);
          const x = leg ? between(leg[2], leg[3], (t - leg[0]) / (leg[1] - leg[0])) : near;
          return { rows: YARN[(((Math.floor(x / 1.5) % 3) + 3) % 3)], tone: 'toy', x, y: 0, alpha: clamp01(t / 150) };
        },
      },
      {
        id: 'laser', ms: 3900, say: 'where did it go?', face: 'roomy', events: [[3000, 'say']], end: ['hearts'],
        // Three pounces. The dot waits where each run ends, then it's gone.
        chase: [{ at: 350, until: 900, to: 1 }, { at: 1250, until: 1750, to: 0.25 }, { at: 2100, until: 2600, to: 0.8 }],
        pose(t) {
          const run = this.chase.find((c) => t >= c.at && t < c.until);
          return run ? flip(t, 80, 'walk1', 'walk2') : t > 2600 && t < 2950 ? 'eat' : 'sit';
        },
        lift(t) { return this.chase.reduce((h, c) => h + hop(t, c.until - 260, 260, 4), 0); },
        dot: { rows: DOT, tone: 'laser' },
      },
    ],

    wave: [
      {
        id: 'wave', ms: 1900, say: 'hi!', face: 'right', events: [[300, 'say']],
        pose: (t) => (t < 250 || t > 1650 ? 'sit' : flip(t - 250, 220, 'hi5', 'wave2')),
      },
      {
        id: 'hops', ms: 1900, say: 'hello!', headroom: 6, events: [[250, 'say']],
        pose: (t) => (hop(t, 150, 420, 5) + hop(t, 630, 420, 5) + hop(t, 1110, 420, 5) > 1.5 ? 'hi5' : 'happy'),
        lift: (t) => hop(t, 150, 420, 5) + hop(t, 630, 420, 5) + hop(t, 1110, 420, 5),
      },
      {
        id: 'spin', ms: 2300, say: 'hey hey!', face: 'right', events: [[1300, 'say']],
        pose: (t) => (t < 1200 ? flip(t, 90, 'walk1', 'walk2') : t < 2100 ? flip(t, 200, 'hi5', 'wave2') : 'sit'),
        spin: (t) => t < 1200 && Math.floor(t / 150) % 2 === 1, // round and round after its own tail
      },
      {
        id: 'stretch', ms: 2400, say: 'mrrrow~', events: [[500, 'say']],
        pose: (t) => (t < 200 || t > 2000 ? 'sit' : 'stretch'),
      },
    ],
  };

  // Like dealing from a shuffled deck: every move of an action is shown before any repeats,
  // and a new deck never starts with the move just seen.
  P.moveShuffler = function () {
    const decks = {}, last = {};
    return function (kind) {
      if (!decks[kind] || !decks[kind].length) {
        const deck = P.MOVES[kind].slice();
        for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
        if (deck[deck.length - 1] === last[kind]) deck.unshift(deck.pop());
        decks[kind] = deck;
      }
      return (last[kind] = decks[kind].pop());
    };
  };
})(typeof window !== 'undefined' ? window.Portfolio : global.Portfolio);
