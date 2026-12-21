// Pixel cat that lives in the empty strip to the right of the terminal text.
// It never walks over text: its allowed range is recomputed every frame. It reacts to clicks
// and to the `pet:action` event the terminal fires for `pet`, `feed` and bare `cat`.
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
  canvas.title = 'pet me';
  const g = canvas.getContext('2d');
  const prop = makeCanvas('pet-prop');
  const pg = prop.getContext('2d');

  const SCALE = () => (innerWidth < 600 ? 2 : innerWidth >= 1400 ? 4 : 3);
  const SPEED = 38; // px per second
  const SLEEP_AFTER = 25000; // ms without input
  const PET_MS = 2400;
  const FEED_MS = 3200;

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
  const floor = () => statusbar.offsetHeight;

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
      return t > 300 && t < FEED_MS - 500 && Math.floor(t / 260) % 2 ? 'eat' : 'sit';
    }
    return 'sit';
  }

  function draw() {
    const now = performance.now();
    g.clearRect(0, 0, W, H);
    paint(g, SPRITES[spriteName(now)], color('--accent', '#33ff66'), now < cat.blinkUntil);
  }

  function place() {
    const s = SCALE();
    canvas.style.width = W * s + 'px';
    canvas.style.height = H * s + 'px';
    canvas.style.left = Math.round(cat.x) + 'px';
    canvas.style.bottom = floor() + 'px';
    canvas.style.transform = cat.dir < 0 ? 'scaleX(-1)' : 'none';
    canvas.style.opacity = cat.visible ? '1' : '0';
  }

  // Hand (pet) or bowl (feed) drawn on the second canvas.
  function drawProp(now) {
    if (!cat.anim || !cat.visible) { prop.style.display = 'none'; return; }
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
    paint(pg, rows, cat.anim.kind === 'pet' ? color('--fg', '#c8f7d0') : color('--accent', '#33ff66'), false);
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
    if (phone.matches) return [8 + 8 * s, right];
    const gutter = term.getBoundingClientRect().right + 12;
    if (right - gutter >= catW * 1.5) return [gutter, right];
    return null;
  }

  // ---- effects (bubble, hearts, z's) ----
  function fx(text, cls, dx, life) {
    const el = document.createElement('span');
    el.className = 'pet-fx ' + cls;
    el.textContent = text;
    const s = SCALE();
    el.style.left = Math.round(cat.x + (dx || 0) * s) + 'px';
    el.style.bottom = floor() + H * s + 2 + 'px';
    document.body.appendChild(el);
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
    if (kind === 'pet') bubble('purr');
    else { bubble('nom!'); hearts(); }
    draw();
  }

  function react(kind) {
    wake();
    if (!cat.visible || cat.mode === 'away') return; // nobody there to react
    if (cat.mode === 'anim') return; // let the current one finish
    if ((kind === 'pet' || kind === 'feed') && !reduceMotion) startAnim(kind);
    else {
      cat.mode = 'sit';
      cat.until = performance.now() + 3000;
      bubble(kind === 'pet' ? 'purr' : kind === 'feed' ? 'nom!' : 'meow!');
      if (kind !== 'meow') hearts();
      draw();
    }
  }

  canvas.addEventListener('click', (e) => { e.stopPropagation(); react(cat.mode === 'sleep' ? 'meow' : 'pet'); });
  window.addEventListener('pet:action', (e) => react(e.detail));
  ['keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, () => (lastInput = performance.now()), true));
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---- behaviour loop ----
  function pickTarget(range) {
    const [a, b] = range;
    cat.target = a + Math.random() * (b - a);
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
        const len = cat.anim.kind === 'pet' ? PET_MS : FEED_MS;
        if (now - cat.anim.start >= len) finishAnim(now);
        else draw();
      } else if (reduceMotion) {
        cat.mode = now - lastInput > SLEEP_AFTER ? 'sleep' : 'sit';
      } else if (cat.mode === 'walk') {
        cat.x += SPEED * dt * cat.dir;
        if (now - cat.frameAt > 180) { cat.frame ^= 1; cat.frameAt = now; draw(); }
        if ((cat.dir > 0 && cat.x >= cat.target) || (cat.dir < 0 && cat.x <= cat.target)) {
          cat.mode = 'sit';
          cat.until = now + 2500 + Math.random() * 5000;
          draw();
        }
      } else if (cat.mode === 'sit' && now > cat.until) {
        if (now - lastInput > SLEEP_AFTER) { cat.mode = 'sleep'; draw(); }
        else pickTarget(range);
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
