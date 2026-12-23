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
  };
  const PROPS = {
    hand: ['.####..', '######.', '#######', '.#.#.#.', '.#.#.#.'],
    palm: ['.#.#.#', '.#.#.#', '.#####', '######', '.#####', '..####', '..###.'], // fingers up, thumb toward the cat
    bowlFull: ['.#.##.#.', '#.####.#', '.######.', '..####..'],
    bowlHalf: ['........', '#.#.##.#', '.######.', '..####..'],
    bowlEmpty: ['........', '#......#', '.######.', '..####..'],
  };

  const W = 16, H = 12;
  const HEAD_X = 13; // head centre column in a right-facing sprite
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
  const PET_MS = 2400;
  const FEED_MS = 3200;
  const PLAY_MS = 2200;
  const WAVE_MS = 1900;
  const PLAY_HIT = 650; // ms until the hand meets the paw
  const ANIM_MS = { pet: PET_MS, feed: FEED_MS, play: PLAY_MS, wave: WAVE_MS };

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
    anim: null, // { kind: 'pet' | 'feed', start }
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
      if (cat.anim.kind === 'pet') return 'happy';
      const t = now - cat.anim.start;
      if (cat.anim.kind === 'wave') return t < 250 || t > WAVE_MS - 250 ? 'sit' : Math.floor((t - 250) / 220) % 2 ? 'wave2' : 'hi5';
      if (cat.anim.kind === 'play') return t < 350 ? 'sit' : t < 1500 ? 'hi5' : 'happy';
      return t > 300 && t < FEED_MS - 500 && Math.floor(t / 260) % 2 ? 'eat' : 'sit';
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
    canvas.style.bottom = floor() + 'px';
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

  // Hand (pet) or bowl (feed) drawn on the second canvas.
  function drawProp(now) {
    if (!cat.anim || !cat.visible || cat.anim.kind === 'wave') { prop.style.display = 'none'; return; }
    const s = SCALE();
    const t = now - cat.anim.start;
    const headPx = cat.dir > 0 ? HEAD_X * s : (W - HEAD_X) * s;
    let rows, left, bottom;
    if (cat.anim.kind === 'pet') {
      rows = PROPS.hand;
      const drop = Math.min(1, t / 300); // hand comes down, strokes, goes up
      const lift = t > PET_MS - 300 ? (t - (PET_MS - 300)) / 300 : 0;
      const stroke = Math.sin(t / 140) * 2.5 * s;
      left = cat.x + headPx - (rows[0].length * s) / 2 + stroke;
      bottom = floor() + H * s - s + (1 - drop + lift) * 6 * s;
      pg.canvas.style.opacity = String(Math.max(0, 1 - lift));
    } else if (cat.anim.kind === 'play') {
      // Hand slides in from the right, taps the raised paw, then backs off and fades.
      rows = PROPS.palm;
      if (t > 1500) { prop.style.display = 'none'; return; }
      const far = 10 * s;
      const gap = t < PLAY_HIT ? (1 - t / PLAY_HIT) * far : t < 1100 ? 0 : ((t - 1100) / 400) * far;
      left = cat.x + W * s + gap;
      bottom = floor() + 4 * s; // palm centred on the raised paw
      pg.canvas.style.opacity = String(Math.min(1, t / 200, t > 1100 ? 1 - (t - 1100) / 400 : 1));
    } else {
      const eaten = t / (FEED_MS - 600);
      rows = eaten < 0.4 ? PROPS.bowlFull : eaten < 0.8 ? PROPS.bowlHalf : PROPS.bowlEmpty;
      const bw = rows[0].length * s;
      left = cat.dir > 0 ? cat.x + W * s - s : cat.x - bw + s;
      bottom = floor();
      pg.canvas.style.opacity = '1';
    }
    prop.width = rows[0].length;
    prop.height = rows.length;
    pg.clearRect(0, 0, prop.width, prop.height);
    paint(pg, rows, cat.anim.kind !== 'feed' ? color('--fg', '#c8f7d0') : color('--bowl', '') || color('--accent', '#33ff66'), false);
    prop.style.display = 'block';
    prop.style.width = prop.width * s + 'px';
    prop.style.height = prop.height * s + 'px';
    prop.style.left = Math.round(left) + 'px';
    prop.style.bottom = Math.round(bottom) + 'px';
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
    el.style.bottom = floor() + (H + (scene.name() ? scene.headroom() : 0)) * s + 2 + 'px';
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

  function startAnim(kind) {
    const now = performance.now();
    if (kind === 'feed') {
      // Face whichever side has room for the bowl.
      const range = allowedRange();
      if (range) cat.dir = cat.x + 8 * SCALE() <= range[1] ? 1 : -1;
    }
    if (kind === 'wave') { cat.dir = 1; setTimeout(() => bubble('hi!'), 300); }
    if (kind === 'play') {
      cat.dir = 1; // allowedRange always leaves room on the right for the hand
      setTimeout(() => { fx('✦', 'pet-heart', 15, 1000); fx('✦', 'pet-heart', 18, 1000); }, PLAY_HIT);
      setTimeout(() => bubble('high five!'), PLAY_HIT + 450);
    }
    cat.mode = 'anim';
    cat.anim = { kind, start: now };
    if (kind === 'pet') setTimeout(hearts, 700);
    draw();
  }

  function finishAnim(now) {
    const kind = cat.anim.kind;
    cat.anim = null;
    cat.mode = 'sit';
    cat.until = now + 2500;
    if (kind === 'pet') bubble(mood() === 'grumpy' ? '...fine. purr' : 'purr');
    else if (kind === 'feed') { bubble('nom!'); hearts(); }
    else if (kind === 'play') hearts();
    draw();
  }

  function remember(kind) {
    if (kind === 'pet') mem.pets++;
    else if (kind === 'play') mem.highfives++;
    else if (kind === 'feed') { mem.feeds++; mem.lastFed = Date.now(); }
    save();
  }

  function react(kind) {
    wake();
    remember(kind);
    if (!cat.visible || cat.mode === 'away') return; // nobody there to react
    if (cat.mode === 'anim') return; // let the current one finish
    if (ANIM_MS[kind] && !reduceMotion) startAnim(kind);
    else {
      cat.mode = 'sit';
      cat.until = performance.now() + 3000;
      bubble({ pet: 'purr', feed: 'nom!', play: 'high five!', wave: 'hi!' }[kind] || 'meow!');
      if (kind !== 'meow' && kind !== 'wave') hearts();
      draw();
    }
  }

  canvas.addEventListener('click', (e) => { e.stopPropagation(); react(cat.mode === 'sleep' ? 'meow' : 'pet'); });
  window.addEventListener('pet:action', (e) => react(e.detail));
  ['keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, () => (lastInput = performance.now()), true));
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Lets a scene draw things around the cat (the circling ship, rain on the umbrella).
  P.catPos = () => (cat.visible && cat.mode !== 'away' ? { x: cat.x, dir: cat.dir } : null);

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
    } else {
      const [a, b] = range;
      if (cat.mode === 'away' || cat.x < a - 1 || cat.x > b + 1) {
        // Just arrived, or the window changed: (re)appear inside the free area.
        const wasHidden = !cat.visible || cat.mode === 'away';
        cat.visible = false;
        cat.x = wasHidden ? b : Math.min(Math.max(cat.x, a), b);
        cat.mode = 'sit';
        cat.anim = null;
        cat.until = now + 800;
        requestAnimationFrame(() => { cat.visible = true; place(); });
      }

      if (cat.mode === 'anim') {
        const len = ANIM_MS[cat.anim.kind];
        if (now - cat.anim.start >= len) finishAnim(now);
        else draw();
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
