// Pixel cat that lives in the empty strip to the right of the terminal text.
// It never walks over text: its allowed range is recomputed every frame. It reacts to clicks
// and to the `pet:action` event the terminal fires for `pet`, `feed`, `play` and bare `cat`.
// It remembers visitors in localStorage: counts, when it was last fed, and its mood.
(function () {
  // '#' = fur, 'o' = eye (left transparent), '.' = empty. Cats face right, 16 x 12.
  const SPRITES = {
    walk1: [
      '................',
      '...........#...#',
      '#..........##.##',
      '#..........#####',
      '.#.........#o#o#',
      '.#.........#####',
      '..#############.',
      '..###########...',
      '..###########...',
      '..###########...',
      '..#.#.....#.#...',
      '..#.#.....#.#...',
    ],
    walk2: [
      '................',
      '...........#...#',
      '...........##.##',
      '##.........#####',
      '..#........#o#o#',
      '..#........#####',
      '..#############.',
      '..###########...',
      '..###########...',
      '..###########...',
      '...#.#...#.#....',
      '..#...#.#...#...',
    ],
    sit: [
      '...........#...#',
      '...........##.##',
      '...........#####',
      '...........#o#o#',
      '...........#####',
      '.........######.',
      '........#######.',
      '........#######.',
      '.#......#######.',
      '.#......#######.',
      '..#.....#######.',
      '...######.#.#...',
    ],
    happy: [ // sitting, eyes shut
      '...........#...#',
      '...........##.##',
      '...........#####',
      '...........#####',
      '...........#####',
      '.........######.',
      '........#######.',
      '........#######.',
      '.#......#######.',
      '.#......#######.',
      '..#.....#######.',
      '...######.#.#...',
    ],
    eat: [ // head down into the bowl
      '................',
      '................',
      '...........#...#',
      '...........##.##',
      '.........#######',
      '........##o#o###',
      '........########',
      '........#######.',
      '.#......#######.',
      '.#......#######.',
      '..#.....#######.',
      '...######.#.#...',
    ],
    hi5: [ // sitting, head tucked left, front paw raised high on the right
      '.........#...#..',
      '.........##.##..',
      '.........#####.#',
      '.........#o#o#.#',
      '.........#####.#',
      '........######.#',
      '........########',
      '........#######.',
      '.#......#######.',
      '.#......#######.',
      '..#.....#######.',
      '...######.#.....',
    ],
    wave2: [ // like hi5, but the paw dipped lower: alternating the two makes a wave
      '.........#...#..',
      '.........##.##..',
      '.........#####..',
      '.........#o#o#..',
      '.........#####.#',
      '........######.#',
      '........########',
      '........#######.',
      '.#......#######.',
      '.#......#######.',
      '..#.....#######.',
      '...######.#.....',
    ],
    lounge: [ // lying down, head up (summer theme)
      '................',
      '................',
      '................',
      '................',
      '................',
      '...........#...#',
      '...........##.##',
      '...........#####',
      '#..........#o#o#',
      '#..........#####',
      '.##############.',
      '..###.######.##.',
    ],
    sleep: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '...........#...#',
      '...........##.##',
      '..##########.###',
      '.###############',
      '.##############.',
      '#.###########...',
    ],
    belly1: [ // on its back, paws in the air
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..#..#.....#...#',
      '..##.##....##.##',
      '..##########.###',
      '.###############',
      '.##############.',
      '#.###########...',
    ],
    belly2: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '...#..#.........',
      '...#..#....#...#',
      '..##.##....##.##',
      '..##########.###',
      '.###############',
      '.##############.',
      '#.###########...',
    ],
    stretch: [ // front paws out, tail end up
      '................',
      '................',
      '.#..............',
      '#...............',
      '#...............',
      '.####...........',
      '.######....#...#',
      '.########..##.##',
      '.###############',
      '.#.#...#####o#o#',
      '.#.#....########',
      '.#.#..##########',
    ],
  };

  const W = 16, H = 12;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const term = document.getElementById('term');
  const statusbar = document.getElementById('statusbar');

  function makeCanvas(id) {
    const c = document.createElement('canvas');
    c.id = id;
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    return c;
  }
  const canvas = makeCanvas('pet');
  canvas.width = W;
  canvas.height = H;
  canvas.title = 'pet Meowch';
  const g = canvas.getContext('2d');
  const prop = makeCanvas('pet-prop');
  const pg = prop.getContext('2d');
  // Costume for the special themes: same pixels as the cat, with room around it for hats and umbrellas.
  const WEAR_X = 4, WEAR_TOP = 13;
  const wear = makeCanvas('pet-wear');
  wear.width = W + WEAR_X * 2;
  wear.height = H + WEAR_TOP;
  const wg = wear.getContext('2d');

  const SCALE = () => (innerWidth < 600 ? 2 : innerWidth >= 1400 ? 4 : 3);
  const SPEED = 38; // px per second
  const SLEEP_AFTER = 25000; // ms without input

  // ---- memory (per browser) ----
  const KEY = 'cat';
  function load() {
    try { return Object.assign({ pets: 0, feeds: 0, highfives: 0, lastFed: 0, firstSeen: 0 }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return { pets: 0, feeds: 0, highfives: 0, lastFed: 0, firstSeen: 0 }; }
  }
  const mem = load();
  if (!mem.firstSeen) mem.firstSeen = Date.now();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* private mode */ } }
  save();
  const P = window.Portfolio || {};
  const scene = P.scene || { name: () => null };
  const mood = () => (P.catMood ? P.catMood(Object.assign({}, mem, { now: Date.now() })) : 'happy');
  P.catStats = () => Object.assign({}, mem, { now: Date.now() });
  const NAG = { hungry: ['feed me?', 'meow? (hungry)', '*stares at bowl*'], grumpy: ['hmph.', '>:(', 'you forgot me'] };
  let nextNag = performance.now() + 4000;

  const cat = {
    x: innerWidth + 10,
    dir: -1,
    mode: 'walk', // walk | sit | sleep | anim | away
    target: null,
    until: 0, // when the current sit ends
    frame: 0,
    frameAt: 0,
    blinkUntil: 0,
    visible: true,
    lift: 0, // hop height, in cat pixels
    hover: 0, // height while walking in low gravity
    anim: null, // { kind, move, start, fired, dir, room, stops }, see moves.js
  };
  let lastInput = performance.now();
  let zTimer = 0;

  const color = (v, fallback) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fallback;
  const floor = () => statusbar.offsetHeight + (scene.name() ? scene.lift() : 0);

  const pace = () => (scene.name() ? scene.pace() : 1); // the Flash is quicker

  // ---- drawing ----
  function paint(ctx, rows, fill, showEyes) {
    ctx.fillStyle = fill;
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '#' || (row[x] === 'o' && showEyes)) ctx.fillRect(x, y, 1, 1);
      }
    });
  }

  function spriteName(now) {
    if (cat.mode === 'walk') return cat.frame ? 'walk2' : 'walk1';
    if (cat.mode === 'sleep') return 'sleep';
    if (cat.mode === 'anim') {
      return cat.anim.move.pose(now - cat.anim.start);
    }
    if (scene.name() === 'summer' && atSpot()) return 'lounge';
    return 'sit';
  }

  // Some scenes have a favourite place (the towel, the presents).
  function atSpot() {
    const range = allowedRange();
    const spot = range && scene.spot(range);
    return spot != null && Math.abs(cat.x - spot) < 3 * SCALE();
  }

  function draw() {
    const now = performance.now();
    g.clearRect(0, 0, W, H);
    const sprite = spriteName(now);
    paint(g, SPRITES[sprite], color('--pet', '') || color('--accent', '#33ff66'), now < cat.blinkUntil);
    if (scene.name()) {
      wg.setTransform(1, 0, 0, 1, 0, 0);
      wg.clearRect(0, 0, wear.width, wear.height);
      wg.translate(WEAR_X, WEAR_TOP);
      scene.wear(wg, sprite, SPRITES[sprite], now < cat.blinkUntil);
    }
  }

  function place() {
    const s = SCALE();
    canvas.style.width = W * s + 'px';
    canvas.style.height = H * s + 'px';
    canvas.style.left = Math.round(cat.x) + 'px';
    if (cat.mode === 'walk' && scene.name()) cat.hover = scene.bounce();
    else cat.hover = cat.hover > 0.1 ? cat.hover * 0.88 : 0; // floats down when it stops
    canvas.style.bottom = Math.round(floor() + Math.max(cat.lift, cat.hover) * s) + 'px';
    canvas.style.transform = cat.dir < 0 ? 'scaleX(-1)' : 'none';
    canvas.style.opacity = cat.visible ? '1' : '0';
    wear.style.display = scene.name() ? 'block' : 'none'; // checked every frame: resizing can end a scene
    if (scene.name()) {
      wear.style.width = wear.width * s + 'px';
      wear.style.height = wear.height * s + 'px';
      wear.style.left = Math.round(cat.x) - WEAR_X * s + 'px';
      wear.style.bottom = canvas.style.bottom;
      wear.style.transform = canvas.style.transform;
      wear.style.opacity = canvas.style.opacity;
    }
  }

  // Hands, bowls and toys, drawn on the second canvas.
  const TONES = {
    hand: () => color('--fg', '#c8f7d0'),
    bowl: () => color('--bowl', '') || color('--accent', '#33ff66'),
    toy: () => color('--bowl', '') || color('--accent', '#33ff66'),
    laser: () => '#ff3b3b',
  };
  function drawProp(now) {
    const s = SCALE();
    const an = cat.anim;
    const t = an ? now - an.start : 0;
    let p = null, left = 0;
    if (an && cat.visible && an.move.prop) {
      p = an.move.prop(t, an.room);
      if (p) left = cat.dir > 0 ? cat.x + p.x * s : cat.x + (W - p.x - p.rows[0].length) * s;
    } else if (an && cat.visible && an.stops) {
      const i = an.move.chase.findIndex((c) => t < c.until + 120);
      if (i >= 0) { // the dot sits still until it's nearly caught, then jumps on
        p = Object.assign({ y: 0, alpha: 1 }, an.move.dot);
        left = an.stops[i].dot + Math.sin(t / 60) * s * 0.4;
      }
    }
    if (!p) { prop.style.display = 'none'; return; }
    prop.width = p.rows[0].length;
    prop.height = p.rows.length;
    if (cat.dir < 0) pg.setTransform(-1, 0, 0, 1, prop.width, 0); // setting the size resets this
    paint(pg, p.rows, TONES[p.tone](), false);
    paint(pg, p.rows.map((row) => row.replace(/[^w]/g, '.').replace(/w/g, '#')), '#ffffff', false); // milk
    prop.style.display = 'block';
    prop.style.opacity = String(p.alpha);
    prop.style.width = prop.width * s + 'px';
    prop.style.height = prop.height * s + 'px';
    prop.style.left = Math.round(left) + 'px';
    prop.style.bottom = Math.round(floor() + p.y * s) + 'px';
  }

  // ---- where is it allowed to be? Only right of the text column. ----
  // Phones have no gutter, so there the cat uses the reserved floor strip (#floor), full width.
  const phone = window.matchMedia('(max-width: 600px)');
  function allowedRange() {
    const s = SCALE();
    const catW = W * s;
    const right = innerWidth - catW - 8 * s - 8; // leave room for the bowl
    const inScene = (range) => (scene.name() ? scene.range(range) : range);
    if (phone.matches) return inScene([8 + 8 * s, right]);
    const gutter = term.getBoundingClientRect().right + 12;
    if (right - gutter >= catW * 1.5) return inScene([gutter, right]);
    return null;
  }

  // ---- effects (bubble, hearts, z's) ----
  function fx(text, cls, dx, life) {
    const el = document.createElement('span');
    el.className = 'pet-fx ' + cls;
    el.textContent = text;
    const s = SCALE();
    el.style.left = Math.round(cat.x + (dx || 0) * s) + 'px';
    const above = (scene.name() ? scene.headroom() : 0) + ((cat.anim && cat.anim.move.headroom) || 0); // clear of hats and hops
    el.style.bottom = floor() + (H + above) * s + 2 + 'px';
    document.body.appendChild(el);
    const over = scene.name() ? el.offsetLeft + el.offsetWidth + 4 - innerWidth : 0; // keep long bubbles on screen
    if (over > 0) el.style.left = el.offsetLeft - over + 'px';
    setTimeout(() => el.remove(), life || 1600);
  }
  function hearts() { [2, 7, 12].forEach((dx, i) => setTimeout(() => fx('♥', 'pet-heart', dx, 1400), i * 150)); }
  function bubble(text) { fx(text, 'pet-bubble', cat.dir > 0 ? 8 : -4, 1600); }

  function wake() {
    lastInput = performance.now();
    if (cat.mode === 'sleep') { cat.mode = 'sit'; cat.until = performance.now() + 1500; }
  }

  // Each action has several moves, dealt from a shuffled deck so it looks different every time.
  const nextMove = P.moveShuffler ? P.moveShuffler() : () => null;

  function startAnim(kind, move) {
    const s = SCALE();
    const range = allowedRange() || [cat.x, cat.x];
    const roomRight = (range[1] - cat.x) / s + 8, roomLeft = (cat.x - range[0]) / s; // the range keeps 8 free on the right
    if (move.face === 'right') cat.dir = 1; // there is always room on the right for a hand
    if (move.face === 'bowl') cat.dir = cat.x + 8 * s <= range[1] ? 1 : -1;
    if (move.face === 'roomy') cat.dir = roomRight >= roomLeft ? 1 : -1;
    const room = cat.dir > 0 ? roomRight : roomLeft;
    cat.mode = 'anim';
    cat.anim = { kind, move, start: performance.now(), fired: 0, dir: cat.dir, room };
    if (move.chase) {
      const reach = Math.min(34, cat.dir > 0 ? roomRight - 8 : roomLeft) * s;
      let from = cat.x;
      cat.anim.stops = move.chase.map((c) => {
        const x = Math.min(range[1], Math.max(range[0], cat.anim.dir * reach * c.to + cat.x));
        const dir = x === from ? cat.dir : x > from ? 1 : -1;
        const stop = { from, x, dir, dot: x + (dir > 0 ? 15 : -1) * s };
        from = x;
        return stop;
      });
    }
    draw();
  }

  function effect(name) {
    const { kind, move } = cat.anim;
    if (name === 'hearts') hearts();
    else if (name === 'sparks') [15, 18].forEach((dx) => fx('✦', 'pet-heart', cat.dir > 0 ? dx : 14 - dx, 1000));
    else bubble(kind === 'pet' && mood() === 'grumpy' ? '...fine. purr' : move.say);
  }

  function runAnim(now) {
    const an = cat.anim, t = now - an.start, { move } = an;
    if (t >= move.ms) { finishAnim(now); return; }
    cat.lift = move.lift ? move.lift(t) : 0;
    if (move.spin) cat.dir = move.spin(t) ? -an.dir : an.dir;
    if (an.stops) move.chase.forEach((c, i) => {
      if (t < c.at) return;
      const k = Math.min(1, (t - c.at) / (c.until - c.at)), stop = an.stops[i];
      cat.x = stop.from + (stop.x - stop.from) * k * (2 - k); // quick start, soft landing
      cat.dir = stop.dir;
    });
    const events = move.events || [];
    while (an.fired < events.length && t >= events[an.fired][0]) effect(events[an.fired++][1]);
    draw();
  }

  function finishAnim(now) {
    (cat.anim.move.end || []).forEach(effect);
    cat.anim = null;
    cat.lift = 0;
    cat.mode = 'sit';
    cat.until = now + 2500;
    draw();
  }

  function remember(kind) {
    if (kind === 'pet') mem.pets++;
    else if (kind === 'play') mem.highfives++;
    else if (kind === 'feed') { mem.feeds++; mem.lastFed = Date.now(); }
    save();
  }

  // 'pet' plays the next move; 'pet:belly' asks for one by name (handy when testing).
  function react(action) {
    const [kind, id] = action.split(':');
    wake();
    remember(kind);
    if (!cat.visible || cat.mode === 'away') return; // nobody there to react
    if (cat.mode === 'anim') return; // let the current one finish
    const moves = P.MOVES && P.MOVES[kind];
    const move = moves && (moves.find((m) => m.id === id) || nextMove(kind));
    if (move && !reduceMotion) startAnim(kind, move);
    else {
      cat.mode = 'sit';
      cat.until = performance.now() + 3000;
      bubble(move ? move.say : 'meow!');
      if (move && kind !== 'wave') hearts();
      draw();
    }
  }

  canvas.addEventListener('click', (e) => { e.stopPropagation(); react(cat.mode === 'sleep' ? 'meow' : 'pet'); });
  window.addEventListener('pet:action', (e) => react(e.detail));
  // Any input wakes it. A click on the cat itself is left to the handler above, which greets a sleeper differently.
  ['keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, (e) => { if (e.target !== canvas) wake(); }, true));
  // New theme, new costume: get up and show it off instead of sitting (or sleeping) through it.
  function onTheme() {
    wake();
    if (cat.mode === 'sit') cat.until = Math.min(cat.until, performance.now() + 500);
    draw();
  }
  new MutationObserver(onTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Lets a scene draw things around the cat (the circling ship, rain on the umbrella).
  P.catPos = () => (cat.visible && cat.mode !== 'away' ? { x: cat.x, dir: cat.dir, asleep: cat.mode === 'sleep' } : null);

  // ---- behaviour loop ----
  function pickTarget(range) {
    const [a, b] = range;
    const spot = scene.name() ? scene.spot(range) : null;
    cat.target = spot != null && Math.random() < (scene.name() === 'summer' ? 0.9 : 0.6) ? spot : a + Math.random() * (b - a);
    cat.dir = cat.target > cat.x ? 1 : -1;
    cat.mode = 'walk';
  }

  let prev = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    const range = allowedRange();

    if (!range) {
      // No empty space right now: slip away and wait.
      cat.visible = false;
      cat.mode = 'away';
      cat.anim = null;
      cat.lift = 0;
    } else {
      const [a, b] = range;
      if (cat.mode === 'away' || cat.x < a - 1 || cat.x > b + 1) {
        // Just arrived, or the window changed: (re)appear inside the free area.
        const wasHidden = !cat.visible || cat.mode === 'away';
        cat.visible = false;
        cat.x = wasHidden ? b : Math.min(Math.max(cat.x, a), b);
        cat.mode = 'sit';
        cat.anim = null;
        cat.lift = 0;
        cat.until = now + 800;
        requestAnimationFrame(() => { cat.visible = true; place(); });
      }

      if (cat.mode === 'anim') {
        runAnim(now);
      } else if (reduceMotion) {
        cat.mode = now - lastInput > SLEEP_AFTER ? 'sleep' : 'sit';
      } else if (cat.mode === 'walk') {
        cat.x += SPEED * pace() * dt * cat.dir;
        if (now - cat.frameAt > (pace() > 1 ? 60 : 180)) { cat.frame ^= 1; cat.frameAt = now; draw(); }
        if ((cat.dir > 0 && cat.x >= cat.target) || (cat.dir < 0 && cat.x <= cat.target)) {
          cat.x = cat.target; // a fast cat can overshoot
          cat.mode = 'sit';
          cat.until = now + (pace() > 1 ? 1200 + Math.random() * 2600 : 2500 + Math.random() * 5000);
          if (scene.name() === 'summer' && atSpot()) cat.until += 9000; // no hurry on the towel
          draw();
        }
      } else if (cat.mode === 'sit' && now > cat.until) {
        if (now - lastInput > SLEEP_AFTER) { cat.mode = 'sleep'; draw(); }
        else pickTarget(range);
      }

      // A hungry or grumpy cat (returning visitor, not fed in a while) says so now and then.
      const m = mood();
      if (NAG[m] && cat.visible && cat.mode === 'sit' && now > nextNag) {
        const lines = NAG[m];
        bubble(lines[Math.floor(Math.random() * lines.length)]);
        nextNag = now + 15000 + Math.random() * 15000;
      }

      if (cat.mode === 'sleep' && now - zTimer > 1400) { zTimer = now; fx('z', 'pet-z', 12, 2200); }
      if ((cat.mode === 'sit' || cat.mode === 'walk') && Math.random() < dt * 0.25) {
        cat.blinkUntil = now + 160; draw(); setTimeout(draw, 170);
      }
    }

    place();
    drawProp(now);
    requestAnimationFrame(tick);
  }

  if (reduceMotion) cat.mode = 'sit';
  draw();
  place();
  requestAnimationFrame(tick);
})();
