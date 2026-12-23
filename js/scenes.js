// Special themes: a pixel scene around Meowch, plus a costume. Everything is drawn here in code.
// The scene fills only the empty space right of the text (on phones, the cat's floor strip)
// and does nothing at all unless one of the special themes is on. pet.js asks it where the cat
// may walk, how high the ground is, and what the cat is wearing.
(function (P) {
  const canvas = document.createElement('canvas');
  canvas.id = 'scene';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const g = canvas.getContext('2d');
  const still = document.createElement('canvas'); // the parts that never move, painted once per size
  const fade = document.createElement('canvas'); // dithered left edge, so the scene dissolves into the page

  const root = document.documentElement;
  const term = document.getElementById('term');
  const statusbar = document.getElementById('statusbar');
  const phone = window.matchMedia('(max-width: 600px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FRAME_MS = 50;
  const CAT_W = 16;

  let name = null; // the scene on screen, or null
  let w = 0, h = 0, s = 3, left = 0; // size in scene pixels, CSS pixels per scene pixel, left edge
  let mini = false; // phone strip
  let G = 0; // ground row: the cat's feet stand on G - 1
  let bob = 0; // how far the ship has risen
  let st = {}; // things a scene works out once per size

  // ---- drawing helpers ----
  const TAU = Math.PI * 2;
  const R = Math.round;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }; // same picture every time
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

  function px(c, x, y, ww, hh, col) { c.fillStyle = col; c.fillRect(R(x), R(y), ww, hh); }
  function disc(c, cx, cy, r, col) {
    c.fillStyle = col;
    for (let y = -r; y <= r; y++) {
      const half = R(Math.sqrt(Math.max(0, (r + 0.4) * (r + 0.4) - y * y)));
      c.fillRect(R(cx) - half, R(cy) + y, half * 2 + 1, 1);
    }
  }
  function line(c, x0, y0, x1, y1, col, thick) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) px(c, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, thick || 1, thick || 1, col);
  }
  // Rows of characters; `pal` maps a character to a color. Anything else is see-through.
  function sprite(c, rows, x, y, pal, flip) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const col = pal[row[i]];
        if (col) px(c, R(x) + (flip ? row.length - 1 - i : i), R(y) + j, 1, 1, col);
      }
    });
  }
  // Vertical gradient in a few flat colors with dithered steps.
  function sky(c, cols, y0, y1) {
    for (let y = y0; y < y1; y++) {
      const v = ((y - y0) / Math.max(1, y1 - y0)) * (cols.length - 1);
      const i = Math.min(cols.length - 2, Math.floor(v));
      px(c, 0, y, w, 1, cols[i]);
      c.fillStyle = cols[i + 1];
      for (let x = 0; x < w; x++) if ((v - i - 0.5) * 2.4 + 0.5 > bayer(x, y)) c.fillRect(x, y, 1, 1);
    }
  }
  function stars(c, n, bottom, col) {
    for (let i = 0; i < n; i++) px(c, rnd(i) * w, rnd(i + 500) * bottom, 1, 1, rnd(i + 900) > 0.75 ? '#ffffff' : col);
  }
  function twinkle(c, t, n, bottom) {
    for (let i = 0; i < n; i++) if (Math.sin(t * 1.5 + i * 2.3) > 0.75) px(c, rnd(i * 7) * w, rnd(i * 7 + 500) * bottom, 1, 1, '#ffffff');
  }
  // Fill from a height function down to the bottom.
  function ridge(c, fn, col) { c.fillStyle = col; for (let x = 0; x < w; x++) { const y = R(fn(x)); c.fillRect(x, y, 1, h - y); } }

  // The cat's middle, in scene pixels. Falls back to a sensible spot when it isn't there yet.
  function catX() {
    const p = P.catPos && P.catPos();
    return p ? (p.x - left) / s + CAT_W / 2 : w * 0.45;
  }
  // Moves a companion (st.pal) toward its place a little behind the cat, whichever side has room.
  // Returns this frame's step; st.pal is null while there is no cat to follow.
  function follow(gap, speed) {
    const p = P.catPos && P.catPos();
    if (!p) { st.pal = null; return 0; }
    const side = p.dir > 0 ? -1 : 1;
    let want = catX() + side * gap;
    if (want > w - 13 || want < edgeW() + 6) want = catX() - side * gap;
    const old = st.pal == null || reduceMotion ? want : st.pal; // starts next to the cat
    const step = clamp(want - old, -speed, speed);
    st.pal = old + step;
    return step;
  }
  // 0..1 while a rare event is on, else -1. Runs `len` seconds, every `every` seconds.
  function event(t, every, len, offset) {
    const v = (t + offset) % every;
    return v < len ? v / len : -1;
  }

  // ==== DUNE ====
  // Sharp crests, soft valleys.
  const duneFar = (x) => st.hz + 5 - 9 * (1 - Math.abs(Math.sin(x * 0.024 + 0.5))) - Math.sin(x * 0.05);
  const duneMid = (x) => st.hz + 21 - 17 * Math.pow(1 - Math.abs(Math.sin(x * 0.0165 + 2.3)), 1.2);
  const duneNear = (x) => (mini ? h - 7 : G - 7) - (mini ? 4 : 13) * Math.pow(1 - Math.abs(Math.sin(x * 0.013 + 0.35)), 1.3);

  // Lit on one side; the shaded side starts at the crest and its edge wanders down the slope.
  function dune(c, fn, lit, shade, deep) {
    for (let x = 0; x < w; x++) {
      const y = R(fn(x));
      px(c, x, y, 1, h - y, lit);
      for (let k = 0; k < deep; k++) {
        const u = x - k * 0.7 - 2 * Math.sin(k * 0.35);
        if (fn(u + 1) > fn(u - 1) && (1 - k / deep) * 1.6 > bayer(x, y + k)) px(c, x, y + k, 1, 1, shade);
      }
    }
  }
  const SHIP = [
    '......kkkk...........',
    '....kkggggkk.........',
    '..kkggwwggggkkkkk....',
    'kkgggwwwgggggggggkkk.',
    'oogggggggggddddddddkk',
    'kkdddddddddddddkkkk..',
    '..kkkddddddkkk.......',
    '.....kk..kk..........',
  ];
  const DUNE = {
    ground: () => (mini ? 2 : 9),
    still(c) {
      st.hz = mini ? 9 : G - R(clamp(h * 0.2, 34, 56)); // far edge of the desert
      sky(c, ['#1d0f1e', '#3d1a24', '#7a2f22', '#c25a26', '#ee9440', '#ffc56e'], 0, h);
      if (!mini) {
        stars(c, 26, h * 0.35, '#b98a8a');
        const r = R(clamp(w * 0.16, 11, 24));
        const sx = w * 0.64, sy = st.hz - r * 0.7;
        for (let k = 4; k > 0; k--) { c.globalAlpha = 0.1; disc(c, sx, sy, r + k * 4, '#ffe0a0'); }
        c.globalAlpha = 1;
        disc(c, sx, sy, r, '#ffe9b8');
        disc(c, sx, sy, r - 3, '#fff6dc');
        disc(c, w * 0.42, h * 0.14, 6, '#d9b79a'); // two moons
        disc(c, w * 0.42 + 2, h * 0.14 - 1, 5, '#ecd2b4');
        px(c, w * 0.42 - 1, h * 0.14 + 1, 2, 2, '#c39c80');
        disc(c, w * 0.8, h * 0.09, 3, '#b88a78');
      }
      dune(c, duneFar, '#d9813f', '#b9622f', 12);
      if (!mini) dune(c, duneMid, '#c56c30', '#8f4522', 34);
      dune(c, duneNear, '#a9552a', '#7d3c1f', 30);
      // ripples and glints of spice on the near sand
      for (let i = 0; i < (mini ? 40 : 110); i++) {
        const x = rnd(i + 40) * w, y = duneNear(x) + 4 + rnd(i + 90) * (h - duneNear(x));
        if (y < h) px(c, x, y, 2 + R(rnd(i) * 5), 1, i % 3 ? '#8d4422' : '#c77539');
      }
    },
    move(c, t) {
      if (!mini) { worm(c, t); }
      // sand on the wind: faint high up, thick near the ground
      const n = R(w * (mini ? 0.35 : 0.8));
      for (let i = 0; i < n; i++) {
        const deep = rnd(i + 3);
        const y = mini ? rnd(i) * h : h - Math.pow(rnd(i), 2.2) * h * 0.5;
        const x = (rnd(i + 70) * w + t * (16 + deep * 40)) % (w + 12) - 6;
        c.globalAlpha = 0.25 + deep * 0.5;
        px(c, x, y + Math.sin(t * 1.3 + i) * 2, 1 + R(deep * 4), 1, '#ffd79a');
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 7; i++) if (Math.sin(t * 2 + i * 1.9) > 0.8) px(c, rnd(i + 11) * w, h - 1 - rnd(i + 21) * 7, 1, 1, '#ffb347');
      if (!mini) ship(c, t);
    },
  };
  // Circles above Meowch, wherever the cat goes: in front, then smaller behind.
  function ship(c, t) {
    const rx = clamp(w * 0.24, 14, 40);
    const want = clamp(catX(), rx + 16, Math.max(rx + 16, w - rx - 12));
    st.shipX = st.shipX == null || reduceMotion ? want : st.shipX + (want - st.shipX) * 0.04;
    const a = t * 0.7 + 0.6;
    const x = st.shipX + Math.cos(a) * rx;
    const y = G - clamp(h * 0.3, 46, 74) + Math.sin(a) * 9 + Math.sin(t * 2.2);
    const behind = Math.sin(a) < 0;
    const flip = Math.sin(a) > 0; // moving left while in front
    const pal = behind
      ? { k: '#4a2a26', g: '#7d5a4c', d: '#5e3f38', w: '#ffc98a', o: '#ff9a4a' }
      : { k: '#1f1416', g: '#8c7a70', d: '#54443f', w: '#8fe3ff', o: '#ffb45a' };
    if (!behind) { // searchlight looking for the cat
      const reach = G - y - 24;
      for (let k = 0; k < reach; k++) {
        const bx = x + ((catX() - x) * k) / (reach + 14), half = 1 + R(k * 0.11);
        for (let i = -half; i <= half; i++) if (bayer(R(bx) + i, R(y) + k) < 0.2) px(c, bx + i, y + 5 + k, 1, 1, '#ffeec0');
      }
    }
    const rows = behind ? SHIP.filter((_, i) => i % 3 !== 1).map((r) => [...r].filter((_, i) => i % 3 !== 1).join('')) : SHIP;
    const bw = rows[0].length;
    // engine trail
    for (let k = 1; k < 9; k++) if (rnd(k + R(t * 12)) > 0.35) px(c, flip ? x + bw / 2 + k * 2 : x - bw / 2 - k * 2, y + (behind ? -1 : 0), 2, 1, k < 4 ? '#ffd08a' : '#d9763a');
    sprite(c, rows, x - bw / 2, y - rows.length / 2, pal, flip);
    if (Math.floor(t * 2) % 2) px(c, x, y - rows.length / 2 - 1, 1, 1, '#ff5a4a');
  }
  // Something very large, far away, now and then.
  function worm(c, t) {
    const p = event(t, 38, 9, 26);
    if (p < 0) return;
    const rise = Math.sin(p * Math.PI);
    const r = clamp(w * 0.13, 10, 18), cx = w * 0.36, cy = duneMid(R(cx)) + 6 + (1 - rise) * (r + 16);
    const dot = (x, y, rad, col) => {
      for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
        const X = R(x) + i, Y = R(y) + j;
        if (i * i + j * j <= rad * rad + 1 && Y < R(duneMid(X))) px(c, X, Y, 1, 1, col);
      }
    };
    for (let a = 0; a <= 1; a += 0.02) {
      const ang = Math.PI * (1 - a * 0.86);
      dot(cx + Math.cos(ang) * r, cy - Math.sin(ang) * r * 1.35, 4, R(a * 50) % 4 < 1 ? '#5e2f1d' : a < 0.5 ? '#9a5a35' : '#84482b');
    }
    const end = Math.PI * 0.12, mx = cx + Math.cos(end) * r, my = cy - Math.sin(end) * r * 1.35;
    dot(mx + 1, my + 1, 4, '#c98a58');
    dot(mx + 2, my + 2, 2, '#2a0f0c');
    for (let i = 0; i < 26; i++) { // sand thrown up where it breaks the surface
      const side = i % 2 ? r : -r, k = (t * 1.4 + rnd(i)) % 1;
      c.globalAlpha = (1 - k) * rise;
      px(c, cx + side + (rnd(i + 5) - 0.5) * 18, duneMid(R(cx + side)) - k * 12, 2, 1, '#f0b87a');
    }
    c.globalAlpha = 1;
  }

  // ==== CHRISTMAS ====
  const snowFar = (x) => st.hz - 7 * Math.sin(x * 0.028 + 0.6) - 3 * Math.sin(x * 0.07);
  const snowMid = (x) => st.hz + (mini ? 4 : 15) - (mini ? 1 : 6) * Math.sin(x * 0.036 + 2.4);
  const BULBS = ['#ff5a5a', '#ffd75a', '#6ad0ff', '#ff9bf0', '#ffffff'];
  function pine(c, x, y, size, col, snow) {
    px(c, x, y - 2, 1, 2, '#3a2a22');
    for (let i = 0; i < size; i++) {
      const half = Math.floor((i % 4) * 0.7 + i / 3.4);
      px(c, x - half, y - 2 - size + i, half * 2 + 1, 1, col);
      if (snow && i % 4 === 3) px(c, x - half, y - 2 - size + i, half, 1, snow);
    }
  }
  function gift(c, x, y, ww, hh, box, ribbon) {
    px(c, x, y - hh, ww, hh, box);
    px(c, x, y - hh, ww, 2, 'rgba(255,255,255,0.22)');
    px(c, x + ww / 2 - 1, y - hh, 2, hh, ribbon);
    px(c, x, y - hh + R(hh / 2), ww, 1, ribbon);
    px(c, x + ww / 2 - 3, y - hh - 2, 2, 2, ribbon);
    px(c, x + ww / 2 + 1, y - hh - 2, 2, 2, ribbon);
    px(c, x + ww - 1, y - hh, 1, hh, 'rgba(0,0,0,0.25)');
  }
  const SLEIGH = [
    '..............................hh',
    '...rr.....................h.h.b.',
    '..rrrr.................h.h.b.bbn',
    'g.rwwr...............b.bbnbbbb..',
    'gg.rr..g.yyyyyyyyyybbbbbbbb.b.b.',
    'gggggggg...........b..b.b.b.....',
    '.gggggg.........................',
    'y.y..y.yy.......................',
    'yyyyyyyy........................',
  ];
  const CHRISTMAS = {
    ground: () => (mini ? 2 : 8),
    still(c) {
      st.hz = mini ? 12 : G - R(clamp(h * 0.16, 26, 44));
      sky(c, ['#050a1c', '#0a1836', '#15305c', '#2c5285'], 0, mini ? h : st.hz + 10);
      stars(c, mini ? 14 : 80, mini ? 8 : st.hz - 20, '#8fa6d0');
      if (!mini) {
        disc(c, w * 0.72, h * 0.16, 9, '#f4efd8');
        disc(c, w * 0.72 + 4, h * 0.16 - 2, 8, '#0b1938'); // crescent
      }
      ridge(c, snowFar, '#48699b');
      if (!mini) for (let i = 0; i < w / 9; i++) { const x = i * 9 + rnd(i) * 6; pine(c, R(x), R(snowFar(x)) + 3, 9 + R(rnd(i + 9) * 6), '#1b3553'); }
      ridge(c, snowMid, '#7d9cc8');
      if (!mini) {
        if (w > 84) cabin(c, R(w * 0.52), R(snowMid(w * 0.52)) + 3);
        for (let i = 0; i < 3; i++) { const x = w * (0.66 + i * 0.07); pine(c, R(x), R(snowMid(x)) + 4, 15 + R(rnd(i + 3) * 7), '#1d4a46', '#c9dcf2'); }
      }
      const base = G - (mini ? 1 : 3);
      ridge(c, (x) => base + Math.sin(x * 0.09) * 0.8, '#dbe8f8');
      ridge(c, (x) => base + 3 + Math.sin(x * 0.05 + 2), '#f4f8ff');
      // the tree, right of where the cat can walk
      const size = mini ? 17 : R(clamp(h * 0.2, 36, 50));
      const tx = w - (mini ? 9 : 15), top = G - 3 - size;
      px(c, tx - 1, G - 4, 3, 4, '#5a3a24');
      st.bulbs = [];
      st.star = [tx, top - 1];
      const tiers = mini ? 3 : 5, th = size / tiers;
      for (let i = 0; i < size; i++) {
        const tier = Math.floor(i / th), into = (i % th) / th;
        const half = R((tier * 0.55 + into * 1.5 + 0.2) * (mini ? 2.1 : 3.1));
        px(c, tx - half, top + i, half * 2 + 1, 1, '#1f7a44');
        px(c, tx + 1, top + i, half, 1, '#17603a');
        if (into < 0.25 && tier) px(c, tx - half - 1, top + i, 2, 1, '#0f4a2b');
        if (i % 4 === 2) for (let k = -half + 1; k < half; k += 4) st.bulbs.push([tx + k + (i % 8 ? 1 : 0), top + i + (Math.abs(k) % 3 ? 0 : 1)]);
        if (into > 0.82) px(c, tx - half, top + i, 2, 1, '#eef5ff');
      }
      // presents
      if (mini) { gift(c, w - 24, G, 6, 5, '#d94141', '#ffe08a'); return; }
      gift(c, w - 21, G + 1, 9, 8, '#3f7fd9', '#ffffff');
      gift(c, w - 11, G + 2, 10, 7, '#8b4fd0', '#ffd75a');
      const m = st.gifts = clamp(R(w * 0.3), 24, 60); // the pile the cat likes to sit next to
      gift(c, m - 4, G, 11, 10, '#d94141', '#ffe08a');
      gift(c, m - 13, G + 1, 9, 7, '#2f9a5a', '#ff7b7b');
      gift(c, m - 2, G - 12, 7, 6, '#f0b63c', '#d94141');
    },
    spot: () => (mini ? null : st.gifts + 9),
    move(c, t) {
      twinkle(c, t, mini ? 4 : 18, mini ? 8 : st.hz - 24);
      st.bulbs.forEach(([x, y], i) => {
        const on = Math.sin(t * 2.4 + i * 2.1) > -0.35;
        if (on) { c.globalAlpha = 0.25; px(c, x - 1, y - 1, 3, 3, BULBS[i % 5]); c.globalAlpha = 1; }
        px(c, x, y, 1, 1, on ? BULBS[i % 5] : '#3b5a44');
      });
      const [sx, sy] = st.star;
      const big = Math.sin(t * 2) > 0 ? 1 : 0;
      px(c, sx - 1 - big, sy, 3 + big * 2, 1, '#ffe27a');
      px(c, sx, sy - 1 - big, 1, 3 + big * 2, '#ffe27a');
      px(c, sx, sy, 1, 1, '#ffffff');
      if (st.smoke && !mini) for (let i = 0; i < 6; i++) {
        const k = (t * 0.16 + i / 6) % 1;
        c.globalAlpha = 0.45 * (1 - k);
        disc(c, st.smoke[0] + Math.sin(k * 5 + i) * 2 + k * 8, st.smoke[1] - k * 22, 1 + R(k * 2), '#c4d2ea');
      }
      c.globalAlpha = 1;
      if (!mini) {
        const p = event(t, 34, 11, 28);
        if (p >= 0) {
          const x = p * (w + 50) - 38, y = h * 0.34 - Math.sin(p * Math.PI) * 14;
          sprite(c, SLEIGH, x, y, { r: '#e04848', w: '#ffe3cf', g: '#a83232', y: '#d9a441', b: '#9c6b45', h: '#c8a27a', n: '#ff5a4a' });
          for (let i = 0; i < 12; i++) if (rnd(i + R(t * 9)) > 0.5) px(c, x - 3 - i * 2, y + 5 + rnd(i) * 5, 1, 1, '#ffe9a8');
        }
      }
      const n = R((w * h) / (mini ? 70 : 170));
      for (let i = 0; i < n; i++) {
        const near = rnd(i + 31) > 0.72, v = near ? 15 : 8;
        const y = (rnd(i) * h + t * v * (0.8 + rnd(i + 8) * 0.4)) % h;
        const x = (rnd(i + 200) * w + Math.sin(t * 0.8 + i) * 3 + t * 2) % w;
        c.globalAlpha = near ? 1 : 0.65;
        px(c, x, y, near && !mini ? 2 : 1, near && !mini ? 2 : 1, '#ffffff');
      }
      c.globalAlpha = 1;
    },
  };
  function cabin(c, x, y) {
    px(c, x - 9, y - 9, 18, 9, '#5b3826');
    for (let i = 1; i < 9; i += 2) px(c, x - 9, y - i, 18, 1, '#4a2c1e');
    px(c, x + 3, y - 20, 3, 8, '#6d4a3a');
    for (let i = 0; i < 8; i++) px(c, x - 12 + i * 1.3, y - 9 - i, 24 - R(i * 2.6), 1, i < 2 ? '#c9dcf2' : '#f4f8ff');
    px(c, x - 6, y - 7, 5, 4, '#ffd070');
    px(c, x - 4, y - 7, 1, 4, '#7a4a2a');
    px(c, x + 2, y - 7, 4, 7, '#8a5434');
    st.smoke = [x + 4, y - 21];
  }

  // ==== SUMMER ====
  const SUMMER = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 8 : G - R(clamp(h * 0.19, 34, 50)); // horizon
      st.shore = mini ? h - 6 : G - 10;
      sky(c, ['#1f7fd0', '#3fa4e4', '#84cff0', '#d4f1f2', '#ffe9c4'], 0, st.hz);
      for (let y = st.hz; y < h; y++) {
        const k = (y - st.hz) / Math.max(1, st.shore - st.hz), cols = ['#12679c', '#1b84b4', '#2fa7c4', '#58c8cf', '#93e3d6'];
        const v = clamp(k, 0, 0.999) * 4, i = Math.floor(v);
        px(c, 0, y, w, 1, cols[i]);
        for (let x = 0; x < w; x++) if (v - i > bayer(x, y)) px(c, x, y, 1, 1, cols[i + 1]);
      }
      if (mini) { ridge(c, () => st.shore, '#f0d595'); return; }
      ridge(c, (x) => st.shore + 1.5 * Math.sin(x * 0.06), '#d9b878'); // wet sand
      ridge(c, (x) => st.shore + 3 + 1.5 * Math.sin(x * 0.06 + 0.3), '#f3dba0');
      for (let i = 0; i < w * 0.7; i++) px(c, rnd(i) * w, st.shore + 5 + rnd(i + 60) * (h - st.shore), 1 + (i % 2), 1, i % 3 ? '#e2c27e' : '#fff0c6');
      // parasol and towel
      const m = st.towel = clamp(R(w * 0.4), 26, 80);
      for (let i = -15; i < 16; i++) px(c, m + i, G - 1, 1, 4, Math.floor((i + 15) / 4) % 2 ? '#ff6f61' : '#fff4e4');
      px(c, m - 15, G + 3, 31, 1, '#c9a562');
      // coconut drink
      px(c, m + 18, G - 4, 6, 4, '#7a4a2a'); px(c, m + 19, G - 5, 4, 1, '#fff6e4');
      line(c, m + 21, G - 6, m + 23, G - 10, '#ff5a8a');
      // beach ball
      const bx = w - 24;
      if (w > 84) { disc(c, bx, G - 2, 4, '#ffffff'); px(c, bx - 1, G - 6, 3, 9, '#ff6f61'); px(c, bx + 2, G - 4, 2, 5, '#3fa4e4'); px(c, bx - 4, G - 3, 2, 3, '#ffd166'); }
      // palm
      st.palm = [w - 16, G - R(clamp(h * 0.24, 42, 64))];
    },
    spot: () => (mini ? R(w * 0.45) : st.towel),
    move(c, t) {
      if (!mini) {
        // sun with slow rays
        const r = R(clamp(w * 0.08, 8, 14)), sx = w * 0.72, sy = h * 0.17;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + t * 0.12, l = r + 5 + (i % 2 ? 3 : 7) + Math.sin(t * 2 + i) * 1.2;
          line(c, sx + Math.cos(a) * (r + 4), sy + Math.sin(a) * (r + 4), sx + Math.cos(a) * l, sy + Math.sin(a) * l, '#ffe27a');
        }
        disc(c, sx, sy, r + 1, '#ffd84f'); disc(c, sx, sy, r - 1, '#fff0a0');
        // clouds
        for (let i = 0; i < 3; i++) {
          const x = ((rnd(i + 4) * w + t * (1.1 + i * 0.4)) % (w + 44)) - 22, y = h * (0.3 + i * 0.09);
          disc(c, x - 7, y, 3, '#ffffff'); disc(c, x, y - 2, 5, '#ffffff'); disc(c, x + 8, y, 3, '#ffffff'); px(c, x - 10, y + 2, 22, 2, '#dcf0f8');
        }
        // sailboat
        const bx = ((t * 1.6 + w * 0.55) % (w + 30)) - 15, by = st.hz + 3 + (Math.sin(t * 1.4) > 0 ? 1 : 0);
        for (let i = 0; i < 11; i++) { px(c, bx + 1, by - 13 + i, 1 + R(i * 0.6), 1, '#ffffff'); if (i > 3) px(c, bx - R((i - 3) * 0.5), by - 13 + i, R((i - 3) * 0.5), 1, '#ff9a76'); }
        px(c, bx - 5, by - 1, 13, 1, '#8a4a30'); px(c, bx - 4, by, 11, 1, '#6d3824');
        // gulls
        for (let i = 0; i < 4; i++) {
          const x = ((rnd(i + 60) * w + t * (5 + i)) % (w + 20)) - 10, y = h * (0.42 + rnd(i + 2) * 0.12) + Math.sin(t + i) * 3;
          const up = Math.floor(t * 4 + i) % 2;
          px(c, x - 3, y - up, 2, 1, '#33566b'); px(c, x - 1, y + 1 - up, 1, 1, '#33566b'); px(c, x, y + 1, 1, 1, '#33566b'); px(c, x + 1, y + 1 - up, 1, 1, '#33566b'); px(c, x + 2, y - up, 2, 1, '#33566b');
        }
      }
      // sparkle on the water
      for (let i = 0; i < w * 0.45; i++) {
        const y = st.hz + 1 + rnd(i + 14) * (st.shore - st.hz - 3);
        if (Math.sin(t * 1.8 + i * 1.7) > 0.45) px(c, (rnd(i) * w + Math.sin(t * 0.7 + i) * 2 + w) % w, y, 2 + (i % 3), 1, i % 4 ? '#b8f0ea' : '#ffffff');
      }
      // surf running up the beach and back
      for (let x = 0; x < w; x++) {
        const reach = st.shore + (mini ? 0 : 1.5 * Math.sin(x * 0.06)) + Math.sin(t * 0.9) * (mini ? 1 : 2) + Math.sin(x * 0.16 + t * 0.6);
        px(c, x, st.shore - 3, 1, Math.max(1, R(reach) - st.shore + 3), '#93e3d6');
        px(c, x, reach, 1, mini ? 1 : 2, '#ffffff');
      }
      if (mini) return;
      const m = st.towel;
      line(c, m - 13, G - 1, m - 9, G - 34, '#f6f1e6'); // parasol
      for (let i = 0; i < 11; i++) {
        const half = R(Math.sqrt(i / 10) * 19);
        for (let x = -half; x <= half; x++) {
          const seg = Math.floor(((x / Math.max(1, half) + 1) / 2) * 6.99);
          px(c, m - 9 + x, G - 44 + i, 1, 1, seg % 2 ? '#ffffff' : i > 8 ? '#e0483f' : '#ff6f61');
        }
      }
      px(c, m - 9, G - 46, 1, 2, '#f6f1e6');
      const [px0, py0] = st.palm; // trunk stands still, fronds sway
      for (let y = py0; y < G + 1; y++) {
        const k = (G - y) / (G - py0);
        px(c, px0 + 9 - 9 * k * k, y, 3, 1, y % 3 ? '#a87445' : '#7e5230');
      }
      [[-1, 0.15, 21], [-1, 0.75, 17], [1, 0.1, 17], [1, 0.7, 15], [-1, -0.55, 15], [1, -0.6, 13]].forEach(([dir, drop, len], i) => {
        const sway = Math.sin(t * 1.1 + i) * 0.08;
        for (let k = 0; k < len; k++) {
          const u = k / len, x = px0 + 1 + dir * k * 0.95, y = py0 + (drop + sway) * k + u * u * 9;
          px(c, x, y, 1, 2, '#2f9a4e');
          px(c, x, y + 2, 1, R((1 - u) * 3) + (k % 2), k % 2 ? '#1f7a3e' : '#2a8a47');
        }
      });
      disc(c, px0, py0 + 3, 1, '#6d4426'); disc(c, px0 + 3, py0 + 4, 1, '#7e5230');
    },
  };

  // A row of buildings with lit windows. A few windows go in st.win, to switch on and off.
  function skyline(c, seed, base, minH, varH, col, lit) {
    for (let x = -3, i = 0; x < w; i++) {
      const bw = 9 + R(rnd(i + seed) * 10), bh = minH + R(rnd(i + seed + 40) * varH);
      px(c, x, base - bh, bw, bh + 40, col);
      if (rnd(i + seed + 80) > 0.6) px(c, x + R(bw / 2), base - bh - 5, 1, 5, col);
      for (let yy = base - bh + 3; yy < base - 3; yy += 4) for (let xx = x + 2; xx < x + bw - 2; xx += 3) {
        const q = rnd(xx * 3.1 + yy * 7.7 + seed);
        if (q > 0.68) { px(c, xx, yy, 1, 2, q > 0.9 ? '#ffd98a' : lit); if (q > 0.965) st.win.push([xx, yy]); }
      }
      x += bw + (rnd(i + seed + 7) > 0.7 ? 3 : 0);
    }
  }

  // ==== RAIN ====
  const RAIN = {
    ground: () => (mini ? 1 : 7),
    still(c) {
      sky(c, ['#0c121b', '#141e2b', '#20303f', '#34495a'], 0, h);
      st.win = [];
      if (mini) { skyline(c, 9, G, 6, 9, '#121b26', '#5f6f62'); px(c, 0, G - 1, w, h, '#1c2733'); return; }
      skyline(c, 5, G - 6, 48, 40, '#1b2937', '#3e4f56');
      skyline(c, 9, G - 3, 24, 28, '#111a25', '#8f8052');
      // pavement and wet road
      px(c, 0, G - 4, w, 3, '#3a4857'); px(c, 0, G - 4, w, 1, '#55677a');
      px(c, 0, G - 1, w, h, '#1c2733');
      for (let i = 0; i < w * 0.6; i++) px(c, rnd(i) * w, G + rnd(i + 30) * (h - G), 2 + R(rnd(i + 5) * 5), 1, i % 4 ? '#263545' : '#3c5266');
      st.puddles = [0.3, 0.62].map((k, i) => [R(w * k), G + 3 + i, R(clamp(w * 0.09, 6, 13))]);
      st.puddles.forEach(([x, y, r]) => { for (let j = -1; j < 2; j++) px(c, x - r + Math.abs(j) * 3, y + j, r * 2 - Math.abs(j) * 6, 1, j < 0 ? '#7e9ab2' : '#4b657c'); });
      // lamp post with its pool of light
      const lx = st.lamp = w - 12, ly = G - 50;
      for (let k = 0; k < 46; k++) {
        const half = 3 + R(k * 0.4);
        for (let x = -half; x <= half; x++) if (bayer(lx - 7 + x, ly + k) < 0.22 - k * 0.003) px(c, lx - 7 + x, ly + 4 + k, 1, 1, '#7d7352');
      }
      for (let k = 0; k < 6; k++) px(c, lx - 14 + k, G + k, 13 - k * 2, 1, k % 2 ? '#6d6243' : '#a08a50');
      px(c, lx, ly, 2, 50, '#0a0f15'); px(c, lx - 1, G - 3, 4, 3, '#0a0f15'); px(c, lx - 8, ly - 1, 10, 1, '#0a0f15');
      px(c, lx - 10, ly, 6, 2, '#0a0f15'); px(c, lx - 9, ly + 2, 4, 2, '#ffe9a8');
    },
    move(c, t) {
      if (!mini) {
        st.win.forEach(([x, y], i) => { if (Math.sin(t * 0.3 + i * 3) > 0.4) px(c, x, y, 1, 2, '#1a2531'); });
        // distant lightning: one slow, dim swell of light, never a flicker
        const p = event(t, 23, 1.8, 12);
        if (p >= 0) {
          const glow = Math.sin(p * Math.PI);
          c.globalAlpha = glow * 0.16; px(c, 0, 0, w, G - 4, '#bcd4ff');
          c.globalAlpha = glow * 0.55;
          for (let k = 0, x = w * 0.55; k < 13; k++) { const nx = x + (rnd(k + 2) - 0.5) * 9; line(c, x, h * 0.2 + k * 4, nx, h * 0.2 + k * 4 + 4, '#e4eeff'); x = nx; }
          c.globalAlpha = 1;
        }
        for (let i = 0; i < w / 8; i++) { // low cloud
          const x = ((rnd(i) * (w + 60) + t * (1.4 + rnd(i + 5))) % (w + 60)) - 30, y = rnd(i + 20) * h * 0.09 - 2;
          disc(c, x, y, 7 + R(rnd(i + 3) * 5), i % 2 ? '#26333f' : '#1c2732'); disc(c, x + 11, y + 2, 6, i % 2 ? '#26333f' : '#1c2732');
        }
      }
      const cx = R(catX()), half = 11, there = P.catPos && P.catPos();
      const roof = G - (mini ? 19 : 22); // top of the umbrella
      const n = R((w * h) / (mini ? 60 : 130));
      c.fillStyle = '#9cc4e4';
      for (let i = 0; i < n; i++) {
        const near = rnd(i + 17) > 0.6, v = near ? 130 : 95;
        const y = (rnd(i) * h + t * v) % h;
        const x = (((rnd(i + 300) * w - y * 0.16) % w) + w) % w;
        const dx = Math.abs(x - cx);
        if (there && dx <= half && y > roof + (dx * dx) / 26) continue; // dry under the umbrella
        c.globalAlpha = near ? 0.75 : 0.38;
        c.fillRect(R(x), R(y), 1, near ? 4 : 3);
      }
      c.globalAlpha = 0.9;
      if (there) for (let i = 0; i < 9; i++) { // splashes on top, drips off the rim
        const k = (t * 2.6 + rnd(i)) % 1, x = (rnd(i + Math.floor(t * 2.6 + rnd(i)) * 9) - 0.5) * 2 * half;
        const y = roof + (x * x) / 26 - 1;
        px(c, cx + x - 1 - k * 2, y - k * 3, 1, 1, '#d9efff'); px(c, cx + x + 1 + k * 2, y - k * 3, 1, 1, '#d9efff');
        if (i < 4) px(c, cx + (i % 2 ? half + 1 : -half - 1), roof + 6 + ((t * 0.9 + i * 0.27) % 1) * (G - roof - 6), 1, 2, '#bfe2fa');
      }
      for (let i = 0; i < w * 0.22; i++) { // splashes on the ground
        const turn = t * 2.2 + rnd(i) * 7, k = turn % 1, x = rnd(i + Math.floor(turn) * 13) * w;
        if (there && Math.abs(x - cx) < half) continue;
        const y = G + rnd(i + 4) * (h - G);
        if (k < 0.5) { px(c, x - 1 - k * 3, y - 1, 1, 1, '#a9cbe3'); px(c, x + 1 + k * 3, y - 1, 1, 1, '#a9cbe3'); }
      }
      if (!mini) st.puddles.forEach(([x, y, r], i) => { // rings
        const k = (t * 0.8 + i * 0.4) % 1, q = R(k * r * 0.8);
        c.globalAlpha = 1 - k;
        px(c, x - q, y, 2, 1, '#cfe6f7'); px(c, x + q - 1, y, 2, 1, '#cfe6f7');
      });
      c.globalAlpha = 1;
    },
  };

  // ==== ODYSSEY ====
  const ODYSSEY = {
    ground: () => (mini ? 5 : 19),
    lift: (t) => (mini || reduceMotion ? 0 : R(Math.sin(t * 1.1) * 1.4)),
    still(c) {
      st.hz = mini ? 9 : G - R(clamp(h * 0.12, 18, 30));
      sky(c, ['#120b2c', '#2b1748', '#5c2a5e', '#a64457', '#e27c4e', '#ffc278'], 0, st.hz);
      stars(c, mini ? 10 : 110, st.hz * 0.6, '#a596cc');
      // ship: deck from L to L + len
      st.L = mini ? 10 : R(clamp(w * 0.13, 8, 40));
      st.R = mini ? w - 10 : Math.min(w - 6, st.L + 150);
      if (!mini) {
        const r = R(clamp(w * 0.1, 8, 18)), sx = w * 0.8;
        for (let k = 3; k > 0; k--) { c.globalAlpha = 0.12; disc(c, sx, st.hz, r + k * 4, '#ffdf9a'); }
        c.globalAlpha = 1;
        disc(c, sx, st.hz, r, '#ffe2a0');
        // the lyre, among the stars
        const X = w * 0.6, Y = h * 0.13;
        const pts = [[0, 0], [-5, 9], [-3, 19], [4, 20], [7, 10]];
        c.globalAlpha = 0.35;
        pts.forEach((p, i) => { const q = pts[(i + 1) % 5]; line(c, X + p[0], Y + p[1], X + q[0], Y + q[1], '#8f82c0'); });
        c.globalAlpha = 1;
        pts.forEach((p) => px(c, X + p[0], Y + p[1], 2, 2, '#fff6d8'));
      }
      for (let y = st.hz; y < h; y++) { // wine-dark sea
        const cols = ['#a14a58', '#6d2c50', '#4a1d42', '#331434', '#260e2a'], v = clamp((y - st.hz) / (h - st.hz), 0, 0.999) * 4, i = Math.floor(v);
        px(c, 0, y, w, 1, cols[i]);
        for (let x = 0; x < w; x++) if (v - i > bayer(x, y)) px(c, x, y, 1, 1, cols[i + 1]);
      }
      if (mini) return;
      // island with someone large on it
      const ix = st.cyc = R(clamp(w * 0.28, 22, 60)), hz = st.hz;
      for (let i = -26; i <= 26; i++) { const top = 11 * Math.pow(Math.cos((i / 26) * 1.5), 0.7) + 2 * Math.sin(i * 0.8); px(c, ix + i, hz - R(Math.max(0, top)), 1, R(Math.max(0, top)) + 1, i > 6 ? '#3d1f45' : '#2e1638'); }
      const by = hz - 11;
      disc(c, ix, by, 8, '#4c2a4f'); px(c, ix - 9, by, 19, 10, '#4c2a4f'); // shoulders
      px(c, ix - 12, by + 2, 4, 9, '#4c2a4f'); px(c, ix + 9, by - 1, 4, 9, '#4c2a4f');
      disc(c, ix, by - 12, 7, '#5e3659'); px(c, ix - 6, by - 20, 3, 3, '#2e1638'); px(c, ix - 1, by - 21, 4, 3, '#2e1638'); px(c, ix + 4, by - 19, 2, 2, '#2e1638');
      px(c, ix + 5, by - 14, 2, 6, '#8a4a60'); // sunset on his cheek
      px(c, ix - 3, by - 7, 7, 1, '#2e1638');
      st.eye = [ix, by - 13];
      // sirens' rock
      st.sirens = null;
      if (w > 84) {
        const rx = w - 13;
        for (let i = -13; i < 14; i++) { const top = 8 - Math.abs(i) * 0.5 + (i % 3 ? 0 : 2); px(c, rx + i, hz - R(top), 1, R(top) + 1, '#2e1638'); }
        const bird = ['..hh...', '.hhf...', '.hff...', '..ww...', '.wwww..', 'wwwwww.', '..ww.ww', '..l.l..'];
        const pal = { h: '#d98a4a', f: '#ffd9b8', w: '#b06a86', l: '#e0a25a' };
        sprite(c, bird, rx - 9, hz - 15, pal); sprite(c, bird, rx + 2, hz - 16, pal, true);
        st.sirens = [rx, hz - 18];
      }
    },
    range: () => (mini ? [st.L + 8, st.R - 26] : [st.L + 7, Math.min(st.R - 30, w)]),
    move(c, t) {
      twinkle(c, t, mini ? 4 : 26, st.hz * 0.55);
      if (!mini) {
        const [ex, ey] = st.eye; // the cyclops watches the ship, and blinks
        if (t % 5.5 < 0.25) px(c, ex - 2, ey, 5, 1, '#2e1638');
        else { px(c, ex - 2, ey - 1, 5, 3, '#fff3d6'); px(c, ex - 1, ey - 2, 3, 5, '#fff3d6'); px(c, ex + clamp(R((catX() - ex) / 24), -1, 1), ey, 1, 2, '#7a1f2c'); }
        if (st.sirens) for (let i = 0; i < 4; i++) { // their song
          const k = (t * 0.22 + i / 4) % 1, x = st.sirens[0] - k * 20 + Math.sin(k * 9 + i) * 3, y = st.sirens[1] - 3 - k * 22;
          c.globalAlpha = Math.sin(k * Math.PI);
          px(c, x, y, 2, 2, '#ffd98a'); px(c, x + 1, y - 4, 1, 4, '#ffd98a'); px(c, x + 2, y - 4, 1, 1, '#ffd98a');
        }
        c.globalAlpha = 1;
        const event1 = event(t, 9, 1, 3); // shooting star
        if (event1 >= 0) for (let k = 0; k < 7; k++) { c.globalAlpha = (1 - k / 7) * (1 - event1); px(c, w * 0.9 - event1 * 40 + k * 2, h * 0.07 + event1 * 18 - k, 1, 1, '#ffffff'); }
        c.globalAlpha = 1;
      }
      for (let i = 0; i < w * 0.5; i++) { // light on the water
        const y = st.hz + 1 + Math.pow(rnd(i + 14), 1.3) * (h - st.hz), sun = Math.abs(rnd(i) - 0.8) < 0.12;
        if (Math.sin(t * 1.3 + i * 1.7) > 0.3) px(c, rnd(i) * w + Math.sin(t * 0.6 + i) * 2, y, 2 + (i % 4), 1, sun ? '#ffc278' : i % 3 ? '#8a3d5c' : '#b05a6a');
      }
      galley(c, t);
      // waves in front of the hull
      const y0 = mini ? h - 3 : G + 12;
      for (let x = 0; x < w; x++) {
        const y = y0 + Math.sin(x * 0.17 + t * 1.6) * 1.2 + Math.sin(x * 0.07 - t) * 0.8;
        px(c, x, y, 1, h - y0 + 3, '#3d1738');
        if (Math.sin(x * 0.17 + t * 1.6) < -0.35) px(c, x, y, 1, 1, '#e8a9a0');
        if (!mini && (x + R(t * 5)) % 23 < 5) px(c, x, y0 + 6, 1, 1, '#7a3658');
      }
    },
  };
  function galley(c, t) {
    const D = G - bob, L = st.L, E = st.R, mid = R((L + E) / 2), deep = mini ? 4 : 11;
    if (!mini) {
      // mast and sail, behind the cat
      const top = D - R(clamp(h * 0.26, 46, 66)), sw = R(clamp((E - L) * 0.17, 8, 24)), foot = D - 21;
      px(c, mid, top - 4, 2, D - top + 4, '#5a3420');
      line(c, mid, top - 3, L + 3, D - 9, '#8a6a58'); line(c, mid + 1, top - 3, E - 3, D - 9, '#8a6a58');
      px(c, mid - sw - 1, top, sw * 2 + 4, 1, '#7a4a2c');
      for (let y = top + 1; y < foot; y++) {
        const u = (y - top) / (foot - top), belly = Math.sin(u * Math.PI) * (2 + Math.sin(t * 0.9) * 0.7);
        px(c, mid - sw + belly, y, sw * 2 + 2, 1, Math.floor((y - top) / 5) % 2 ? '#f1e2c6' : '#e6d2ae');
        px(c, mid - sw + belly, y, 2, 1, '#b43a3a'); px(c, mid + sw + belly, y, 2, 1, '#b43a3a');
      }
      const py = R((top + foot) / 2) + 1, qx = mid + 2 + R(Math.sin(t * 0.9) * 0.7); // paw print on the sail
      disc(c, qx, py + 3, 3, '#b43a3a'); px(c, qx - 5, py - 2, 2, 3, '#b43a3a'); px(c, qx - 2, py - 4, 2, 3, '#b43a3a'); px(c, qx + 1, py - 4, 2, 3, '#b43a3a'); px(c, qx + 4, py - 2, 2, 3, '#b43a3a');
      for (let i = 0; i < 6; i++) px(c, mid + 2 + i, top - 4 + Math.sin(t * 5 + i) * 0.8, 1, 2, '#e0574f'); // pennant
    }
    for (let y = 0; y < deep; y++) { // hull narrows toward the keel
      const cut = R(Math.pow(y / deep, 1.5) * (mini ? 5 : 11));
      px(c, L + cut, D + y, E - L - cut * 2, 1, y === 0 ? '#b97a48' : y === 2 && !mini ? '#e0b04f' : y % 3 ? '#7a452a' : '#663721');
    }
    // stern curls over on the left, prow rises on the right
    const up = mini ? 5 : 15;
    for (let k = 0; k < up; k++) {
      const u = k / up;
      px(c, L - 1 - R(Math.sin(u * 2.2) * 4), D - k, 3, 1, '#7a452a');
      px(c, E - 2 + R(u * u * 5), D - k, 3, 1, '#7a452a');
    }
    if (mini) return;
    px(c, L - 3, D - up, 5, 2, '#e0b04f'); px(c, L + 1, D - up + 2, 2, 2, '#e0b04f');
    px(c, E + 2, D - up - 1, 4, 2, '#e0b04f');
    px(c, E - 15, D + 4, 5, 3, '#fff3d6'); px(c, E - 13, D + 4, 2, 3, '#1a1030'); px(c, E - 16, D + 3, 7, 1, '#1a1030'); // painted eye
    for (let x = L + 16, i = 0; x < E - 20; x += 9, i++) { // shields and oars
      disc(c, x + 4, D + 4, 2, i % 2 ? '#b43a3a' : '#3f8f86'); px(c, x + 4, D + 4, 1, 1, '#ffe2a0');
      const a = Math.sin(t * 1.8 - i * 0.12) * 4;
      line(c, x, D + 6, x - 4 + a, D + 15 - Math.abs(a) * 0.3, '#c08a55');
    }
  }

  // ==== STAR WARS ====
  const DROID = [
    '..wwwww..',
    '.wwbkbww.',
    '.wbbbbbw.',
    '.ggggggg.',
    'swwwwwwws',
    'swbbwbbws',
    'swwwwwwws',
    'swbwrwbws',
    'swwwwwwws',
    's.wwwww.s',
    's..ggg..s',
    'ss.....ss',
  ];
  const REBEL = ['r..........', 'wwww.......', '..wwww.....', 'oggwwwkwww.', 'oggwwwwwwww', '..wwww.....', 'wwww.......', 'r..........']; // four wings, seen from the side
  const PANEL = ['g.....g', 'g.....g', 'g.ddd.g', 'gddkddg', 'g.ddd.g', 'g.....g', 'g.....g']; // ball between two panels
  const STARWARS = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      sky(c, ['#03040b', '#060a1a', '#0a1230', '#101c44'], 0, h);
      stars(c, mini ? 30 : 150, h, '#8d9cc8');
      // battle station the size of a moon
      const r = mini ? 6 : R(clamp(w * 0.17, 12, 32)), sx = R(w * (mini ? 0.82 : 0.66)), sy = mini ? 8 : R(h * 0.25);
      for (let y = -r; y <= r; y++) {
        const half = R(Math.sqrt((r + 0.4) * (r + 0.4) - y * y));
        for (let x = -half; x <= half; x++) {
          const light = 0.62 - (x * 0.55 + y * 0.35) / r;
          const plate = rnd(Math.floor((x + 40) / 4) * 13 + Math.floor((y + 40) / 3) * 7) * 0.22;
          const v = light - plate;
          let col = v > 0.75 ? '#c3cad6' : v > 0.45 + bayer(x + 64, y + 64) * 0.2 ? '#929baa' : v > 0.12 + bayer(x + 64, y + 64) * 0.2 ? '#5f6878' : '#2b3140';
          if (y === 0) col = '#252b38'; // trench
          px(c, sx + x, sy + y, 1, 1, col);
        }
      }
      const dr = Math.max(1, R(r * 0.27)), dx = sx - R(r * 0.34), dy = sy - R(r * 0.46);
      disc(c, dx, dy, dr, '#535c6c'); disc(c, dx + 1, dy + 1, Math.max(0, dr - 2), '#7f8898'); px(c, dx, dy, 1, 1, '#d6dce6');
      if (!mini) {
        // planet rising behind the hangar edge
        const pr = R(clamp(w * 0.55, 40, 130)), pcx = w * 0.3, pcy = G + pr * 0.62;
        for (let x = 0; x < w; x++) for (let y = 0; y < G; y++) {
          const d = Math.hypot(x - pcx, y - pcy);
          if (d > pr + 3) continue;
          if (d > pr) { if (bayer(x, y) < 0.4) px(c, x, y, 1, 1, '#d9798c'); continue; }
          const lit = (pcy - y) / pr + (x - pcx) / pr * 0.35 + bayer(x, y) * 0.12;
          const land = Math.sin(x * 0.06 + Math.sin(y * 0.19) * 1.4) + Math.sin(y * 0.27 - x * 0.09) + 0.5 * Math.sin(x * 0.23 + y * 0.1) > 0.7;
          const cloud = Math.sin(x * 0.07 + y * 0.33) + Math.sin(y * 0.5 - x * 0.03) > 1.45;
          px(c, x, y, 1, 1, d > pr - 2 ? '#ffc4bd' : lit > 0.72 ? (cloud ? '#e9b9b4' : land ? '#a34e68' : '#6e3363') : (cloud ? '#a06a80' : land ? '#6c3352' : '#452046'));
        }
        // hangar roof and side post
        px(c, 0, 0, w, 7, '#1a1f2b'); px(c, 0, 7, w, 1, '#394256');
        for (let x = 6; x < w; x += 16) { px(c, x, 3, 8, 2, '#cfe6ff'); px(c, x, 5, 8, 1, '#6d86a8'); }
        px(c, w - 5, 0, 5, G, '#1a1f2b'); px(c, w - 6, 8, 1, G - 8, '#394256');
        for (let y = 16; y < G - 6; y += 14) px(c, w - 3, y, 1, 6, y % 28 === 16 ? '#ff6b5f' : '#5f6d86');
      }
      // polished deck
      const top = G - (mini ? 1 : 3);
      px(c, 0, top, w, h, '#2a3040'); px(c, 0, top, w, 1, '#8fa3c4');
      for (let y = top + 3; y < h; y += 4) px(c, 0, y, w, 1, '#1e2330');
      if (!mini) for (let i = -4; i < w / 14 + 4; i++) line(c, w / 2 + (i * 14 - w / 2) * 0.9, top + 1, w / 2 + (i * 14 - w / 2) * 1.25, h, '#1e2330');
    },
    move(c, t) {
      twinkle(c, t, mini ? 6 : 24, mini ? 8 : h * 0.5);
      if (!mini) {
        // a big wedge-shaped cruiser, very slowly
        const wx = ((t * 1.1 + w * 0.9) % (w + 90)) - 60, wy = h * 0.46;
        for (let i = 0; i < 46; i++) {
          const up = R((46 - i) * 0.13), down = R((46 - i) * 0.07);
          px(c, wx + i, wy - up, 1, up, i % 7 === 3 ? '#8f98a8' : '#a9b2c2'); px(c, wx + i, wy, 1, down + 1, '#5a6373');
          if (i % 5 === 1 && down > 0) px(c, wx + i, wy + 1, 1, 1, '#ffe9a8');
        }
        px(c, wx + 3, wy - 11, 7, 6, '#8f98a8'); px(c, wx + 2, wy - 13, 10, 2, '#a9b2c2');
        px(c, wx - 2, wy - 3, 2, 2, '#7fd0ff'); px(c, wx - 2, wy + 1, 2, 2, '#7fd0ff');
        for (let i = 0; i < 2; i++) dogfight(c, t, i);
        // now and then something jumps to lightspeed
        const p = event(t, 21, 1.6, 12);
        if (p >= 0) {
          const len = p * p * w * 0.9, a = Math.sin(p * Math.PI), jx = w * 0.24, jy = h * 0.15;
          c.globalAlpha = a; line(c, jx, jy, jx + len, jy - len * 0.12, '#bfe4ff'); px(c, jx + len, jy - len * 0.12, 2, 2, '#ffffff'); c.globalAlpha = 1;
        }
      }
      for (let i = 0, x = 5; x < w; x += mini ? 18 : 12, i++) px(c, x, G - (mini ? 1 : 3), 3, 1, Math.sin(t * 2 - i * 0.7) > 0.3 ? '#7fe0ff' : '#3f6f96'); // edge lights
      // the droid trails a little behind Meowch
      const p = P.catPos && P.catPos(), step = follow(17, 1.1);
      const rolling = Math.abs(step) > 0.3;
      if (p) sprite(c, DROID, st.pal - 4, G - 12 + (rolling && Math.floor(t * 8) % 2 ? -1 : 0), { w: '#e9eef6', b: '#3f7fd9', k: '#10131c', g: '#8f9aac', s: '#c3cad6', r: Math.sin(t * 3) > 0 ? '#ff5a4a' : '#7a2f2a' });
      if (p && !rolling && t % 7 < 1.1) { px(c, st.pal + 6, G - 15, 1, 2, '#7fe0ff'); px(c, st.pal + 8, G - 17, 1, 2, '#7fe0ff'); } // beep
      // the saber lights the deck
      if (p && !mini) { c.globalAlpha = 0.3; px(c, catX() + p.dir * 8 - 6, G, 13, 1, '#5cb8ff'); px(c, catX() + p.dir * 8 - 3, G + 1, 7, 1, '#5cb8ff'); c.globalAlpha = 1; }
    },
  };
  // One ship runs, one chases and fires. The pair swaps roles and direction.
  function dogfight(c, t, i) {
    const len = 8, turn = Math.floor((t + i * 9 + 6) / 15), p = event(t, 15, len, i * 9 + 6);
    if (p < 0) return;
    const left2right = (turn + i) % 2 === 0, dir = left2right ? 1 : -1;
    const at = (q) => [left2right ? q * (w + 70) - 35 : w + 35 - q * (w + 70), h * (0.2 + 0.32 * rnd(turn * 3 + i)) + Math.sin(q * 9 + i) * h * 0.05];
    const [ax, ay] = at(p), [bx, by] = at(p - 0.24);
    const rebelRuns = turn % 2 === 0;
    const rebel = (x, y) => sprite(c, REBEL, x - 5, y - 4, { w: '#dfe4ec', g: '#8f98a8', r: '#ff5a4a', k: '#26304a', o: '#ff9f5a' }, dir < 0);
    const panel = (x, y) => sprite(c, PANEL, x - 3, y - 3, { g: '#9aa4b8', d: '#6f7a90', k: '#151a28' });
    const col = rebelRuns ? '#6dff7a' : '#ff5f52';
    for (let k = 0; k < 3; k++) {
      const u = (t * 1.5 + k / 3) % 1, x = bx + dir * (8 + u * 46), y = by + (ay - by) * u;
      if (dir * (ax - x) > 8 || u > 0.9) { px(c, x, y - 2, 4, 1, col); px(c, x, y + 2, 4, 1, col); }
    }
    (rebelRuns ? rebel : panel)(ax, ay);
    (rebelRuns ? panel : rebel)(bx, by);
  }

  // ==== DC ====
  // Flying to the right; three frames of cape.
  const HERO = [
    ['rr............', '.rrrrr..kk....', '..rrrrrkss....', '.RRbbbbbbbbbss', 'RR.bbbyb......', '..RR..........'],
    ['..............', 'rrrrrr..kk....', '.rrrrrrkss....', '.RRbbbbbbbbbss', 'RR.bbbyb......', '..RR..........'],
    ['.rrr..........', 'rr.rrr..kk....', '...rrrrkss....', '.RRbbbbbbbbbss', 'RR.bbbyb......', '..RR..........'],
  ];
  const HERO_PAL = { r: '#e8323a', R: '#b0202c', b: '#2f62d0', s: '#f3c39a', k: '#15142e', y: '#ffd23f' };
  // Always somewhere in the sky: each pass crosses at a new height, swooping, with a loop on the way.
  function heroAt(t) {
    const pass = Math.floor(t / 10), p = t / 10 - pass, dir = pass % 2 ? -1 : 1, r = clamp(h * 0.055, 8, 15);
    const across = p * (w + 36) - 18;
    const a = clamp((p - 0.42) / 0.2, 0, 1) * TAU;
    return [(dir > 0 ? across : w - across) + dir * Math.sin(a) * r, h * (0.36 + 0.14 * rnd(pass + 3)) + Math.sin(p * 8 + pass) * h * 0.035 - (1 - Math.cos(a)) * r];
  }
  function hero(c, t) {
    const [x, y] = heroAt(t), [nx, ny] = heroAt(t + 0.08);
    for (let i = 2; i < 12; i++) { // slipstream
      const [bx, by] = heroAt(t - i * 0.09);
      if (Math.abs(bx - x) > w / 2) break; // that was the previous pass
      c.globalAlpha = 0.55 - i * 0.045;
      px(c, bx, by + (i % 3) - 1, 2, 1, '#cfe0ff');
    }
    c.globalAlpha = 1;
    // turn the sprite toward where he's going, in 45 degree steps, keeping the cape on his back
    const ang = R(Math.atan2(ny - y, Math.abs(nx - x)) / (Math.PI / 4)) * (Math.PI / 4);
    const co = Math.cos(ang), si = Math.sin(ang), rows = HERO[Math.floor(t * 8) % 3], m = nx < x ? -1 : 1;
    for (let v = -8; v <= 8; v++) for (let u = -8; u <= 8; u++) {
      const row = rows[R(-u * si + v * co + 2.5)], col = row && HERO_PAL[row[R(u * co + v * si + 6.5)]];
      if (col) px(c, x + u * m, y + v, 1, 1, col);
    }
  }
  const DC = {
    ground: () => (mini ? 2 : 9),
    pace: () => 8,
    still(c) {
      st.win = [];
      sky(c, ['#0a0e30', '#16205c', '#332a7c', '#6e3384', '#c24a72', '#f08a5c'], 0, G);
      if (!mini) stars(c, 40, h * 0.3, '#8f9ce0');
      // halftone dots, bigger toward the horizon, like cheap comic print
      for (let y = mini ? 2 : R(h * 0.3), row = 0; y < G; y += 5, row++) for (let x = (row % 2) * 3; x < w; x += 6) {
        const k = (y - h * 0.3) / (G - h * 0.3);
        c.globalAlpha = 0.1 + clamp(k, 0, 1) * 0.16;
        if (k > 0.55 && !mini) { px(c, x - 1, y, 3, 1, '#ffd9a0'); px(c, x, y - 1, 1, 3, '#ffd9a0'); } else px(c, x, y, k > 0.25 ? 2 : 1, k > 0.25 ? 2 : 1, '#ffd9a0');
      }
      c.globalAlpha = 1;
      if (mini) skyline(c, 21, G, 5, 9, '#141736', '#6a5f9c');
      else {
        skyline(c, 13, G - 8, 46, 40, '#2b2660', '#584f9a');
        // newsroom tower with a globe on its roof
        const tx = R(clamp(w * 0.4, 30, 90)), th = R(clamp(h * 0.24, 44, 66)), top = G - 4 - th;
        px(c, tx - 8, top, 17, th, '#1d1d4c'); px(c, tx - 6, top - 4, 13, 4, '#1d1d4c'); px(c, tx - 8, top, 17, 1, '#4a4490');
        for (let y = top + 4; y < G - 6; y += 4) for (let x = -6; x < 7; x += 3) if (rnd(x * 5 + y) > 0.45) px(c, tx + x, y, 1, 2, '#ffd98a');
        disc(c, tx, top - 11, 6, '#e0a83a'); disc(c, tx - 1, top - 12, 4, '#ffd768'); px(c, tx, top - 17, 1, 13, '#b57f24'); px(c, tx - 6, top - 11, 13, 1, '#b57f24');
        line(c, tx - 10, top - 8, tx + 10, top - 14, '#fff0b8');
        skyline(c, 21, G - 3, 14, 24, '#14143a', '#a8844e');
        // water tower
        const wx = w - 14, wy = G - 4;
        px(c, wx - 5, wy - 14, 1, 14, '#0c0c26'); px(c, wx + 5, wy - 14, 1, 14, '#0c0c26'); line(c, wx - 5, wy - 1, wx + 5, wy - 13, '#0c0c26');
        px(c, wx - 7, wy - 27, 15, 13, '#4a2a44'); for (let i = -6; i < 8; i += 3) px(c, wx + i, wy - 27, 1, 13, '#3a1f38');
        for (let i = 0; i < 5; i++) px(c, wx - 8 + i * 1.6, wy - 28 - i, 17 - R(i * 3.2), 1, '#2a1430');
        // where the signal lands
        st.sig = [R(w * 0.68), R(h * 0.17), R(clamp(w * 0.13, 11, 20))];
      }
      // brick rooftop
      const y0 = G - (mini ? 1 : 4);
      px(c, 0, y0, w, h, '#5d2c48');
      for (let y = y0 + 2, row = 0; y < h; y += 3, row++) { px(c, 0, y, w, 1, '#431d38'); for (let x = (row % 2) * 4; x < w; x += 8) px(c, x, y + 1, 1, 2, '#431d38'); }
      px(c, 0, y0, w, mini ? 1 : 2, '#b0647a');
    },
    move(c, t) {
      st.win.forEach(([x, y], i) => { if (Math.sin(t * 0.35 + i * 3) > 0.4) px(c, x, y, 1, 2, '#1a1842'); });
      if (!mini) {
        twinkle(c, t, 10, h * 0.28);
        // searchlight, and a bat on the clouds
        const [sx, sy, r] = st.sig, sway = R(Math.sin(t * 0.35) * 3), fx = R(w * 0.9), fy = G - 34;
        for (let k = 0; k < 1; k += 1 / Math.max(1, fy - sy)) {
          const bx = fx + (sx + sway - fx) * k, by = fy + (sy - fy) * k, half = 1 + k * r * 0.85;
          for (let i = -R(half); i <= half; i++) if (bayer(R(bx) + i, R(by)) < 0.1) px(c, bx + i, by, 1, 1, '#ffe9a0');
        }
        for (let i = 0; i < 5; i++) { const q = sx + (i - 2) * r * 0.7 + Math.sin(t * 0.2 + i) * 2; disc(c, q, sy + (i % 2 ? 3 : -2), R(r * 0.7), '#3b3a80'); }
        disc(c, sx + sway, sy, r, '#ffe58a'); disc(c, sx + sway, sy, r - 2, '#fff2b4');
        const m = r / 9.5;
        for (let x = -R(8 * m); x <= R(8 * m); x++) { // wings scalloped below, ears in the middle
          const u = Math.abs(x) / m;
          const up = u < 1.2 ? -2.2 : u < 2.2 ? -3.6 : u < 3 ? -1.4 : -3 + (u - 3) * 0.35;
          const down = u < 1.5 ? 4 : 1.2 + Math.abs(Math.sin(u * 0.95)) * 1.8 - u * 0.12;
          px(c, sx + sway + x, sy + up * m, 1, Math.max(1, R((down - up) * m)), '#1a1842');
        }
        hero(c, t);
        // and a green light, on patrol
        const q = event(t, 23, 3, 4);
        if (q >= 0) for (let i = 0; i < 16; i++) {
          const k = q * 1.25 - i * 0.012; if (k < 0 || k > 1.05) continue;
          c.globalAlpha = 1 - i / 16; disc(c, w * (0.2 + k * 0.85), h * (0.5 - k * 0.42), i ? 0 : 1, i ? '#4fe07a' : '#d8ffe0');
        }
        c.globalAlpha = 1;
      }
      // speed trail: red blur and forked lightning behind the fastest cat alive
      const pos = P.catPos && P.catPos(), x = catX();
      if (!pos || !st.trail || Math.abs(st.trail[0] - x) > 40) st.trail = []; // new on a theme switch, a hidden cat, or a jump
      if (!pos || reduceMotion) return;
      st.trail.unshift(x);
      st.trail.length = Math.min(st.trail.length, 11);
      const tail = st.trail[st.trail.length - 1], len = Math.abs(tail - x), dir = tail > x ? 1 : -1;
      if (len < 3) return;
      for (let k = 0; k < len; k++) {
        const a = 1 - k / len;
        for (const [y, col] of [[-10, '#ff4a40'], [-8, '#d42027'], [-6, '#ff4a40'], [-4, '#d42027'], [-2, '#ffb03a']]) if (a * 0.9 > bayer(R(x) + k * dir + 99, y + 20)) px(c, x + k * dir, G + y, 1, y === -2 ? 1 : 2, col);
      }
      for (let b = 0; b < 3; b++) for (let k = 0, y = -3 - b * 3; k < len + 5; k += 3) {
        const ny = clamp(y + (rnd(k * 3 + b * 17 + Math.floor(t * 20)) - 0.5) * 7, -13, -1);
        line(c, x + k * dir, G + y, x + (k + 3) * dir, G + ny, b === 1 ? '#ffffff' : '#ffe14d');
        y = ny;
      }
    },
  };

  // ==== CYBERPUNK ====
  const NEON = ['#ff3d9a', '#2de2e6', '#f9e04b', '#9d5cff', '#ff7a3d'];
  const HOLO = [
    '##........##',
    '###......###',
    '############',
    '#..........#',
    '#..ll..rr..#',
    '#..ll..rr..#',
    '#..........#',
    '#....##....#',
    '#..#.##.#..#',
    '#...#..#...#',
    '.#........#.',
    '..########..',
  ];
  // Made-up characters: a random but mirrored 5 x 5 pattern reads as signage from a distance.
  function glyph(c, x, y, seed, col) {
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rnd(seed * 31 + j * 7 + i) > 0.42) { px(c, x + i, y + j, 1, 1, col); px(c, x + 4 - i, y + j, 1, 1, col); }
  }
  const mirror = document.createElement('canvas');
  const CYBERPUNK = {
    ground: () => (mini ? 4 : 11),
    still(c) {
      st.win = [];
      sky(c, ['#06031a', '#120a38', '#33125e', '#731c78', '#c92f7c'], 0, G);
      if (mini) { skyline(c, 33, G, 5, 9, '#150b2e', '#2a7f96'); st.signs = [0.12, 0.34, 0.58, 0.83].map((k, i) => ({ x: R(w * k), y: G - 9, n: 1, col: NEON[i], seed: i + 3 })); return; }
      skyline(c, 41, G - 14, 70, 60, '#2a1454', '#5a3f9c');
      // a megatower that narrows as it climbs, with light strips
      const tx = st.tower = R(w * 0.64), top = st.top = G - R(clamp(h * 0.42, 74, 120));
      [[13, 0], [10, 0.45], [7, 0.75]].forEach(([half, from]) => {
        const y1 = G - 6 - R((G - 6 - top) * from);
        px(c, tx - half, top + (half === 7 ? 0 : half === 10 ? 12 : 30), half * 2 + 1, y1 - top, '#1b0d3a');
      });
      px(c, tx, top - 12, 1, 12, '#1b0d3a');
      for (let y = top + 34; y < G - 12; y += 3) for (let x = -11; x < 12; x += 2) if (rnd(x * 9 + y * 5) > 0.6) px(c, tx + x, y, 1, 1, rnd(x + y * 3) > 0.7 ? '#f9b8dc' : '#6a4fb0');
      px(c, tx - 13, top + 30, 1, G - top - 36, '#2de2e6'); px(c, tx + 13, top + 30, 1, G - top - 36, '#ff3d9a');
      skyline(c, 33, G - 3, 26, 34, '#150b2e', '#2a7f96');
      // elevated track
      const ry = st.rail = G - 27;
      px(c, 0, ry, w, 2, '#0d0620'); px(c, 0, ry, w, 1, '#4a2f80');
      for (let x = 10; x < w; x += 34) px(c, x, ry + 2, 3, 26, '#0d0620');
      // neon signs down the fronts of the buildings
      st.signs = [];
      for (let i = 0, x = R(w * 0.2); x < w - 34; x += 19 + R(rnd(i + 60) * 14), i++) st.signs.push({ x, y: G - 58 - R(rnd(i + 70) * 22), n: 3 + R(rnd(i + 80)), col: NEON[i % 5], seed: i + 3 });
      // pavement
      px(c, 0, G - 3, w, 3, '#241540'); px(c, 0, G - 3, w, 1, '#5a3a94');
      // ramen stall
      const sx = st.stall = w - 25;
      px(c, sx, G - 21, 24, 21, '#1a0e2c'); px(c, sx + 2, G - 16, 20, 8, '#ffb65c'); px(c, sx + 2, G - 16, 20, 1, '#ffe0a0');
      px(c, sx + 5, G - 14, 3, 6, '#5a2a3c'); px(c, sx + 5, G - 15, 3, 2, '#f3c39a'); px(c, sx + 4, G - 17, 5, 2, '#f4f0ff'); // the cook
      px(c, sx + 13, G - 10, 6, 2, '#e8e0fa'); // pot
      px(c, sx - 1, G - 8, 26, 2, '#7a3f4e'); px(c, sx + 1, G - 6, 22, 6, '#3a1a3c');
      for (let i = 0; i < 26; i++) px(c, sx - 1 + i, G - 22, 1, i % 4 < 2 ? 5 : 4, i % 4 < 2 ? '#e0344a' : '#f4e6d8');
      [3, 10, 17].forEach((x) => { px(c, sx + x, G - 5, 3, 1, '#a87a9a'); px(c, sx + x + 1, G - 4, 1, 4, '#6a4a70'); });
    },
    move(c, t) {
      st.win.forEach(([x, y], i) => { if (Math.sin(t * 0.4 + i * 3) > 0.3) px(c, x, y, 1, 2, '#1c1140'); });
      // signs glow, and breathe slowly
      st.signs.forEach((b, i) => {
        const hh = b.n * 7 + 1, on = 0.72 + 0.28 * Math.sin(t * 0.9 + i * 1.7);
        c.globalAlpha = 0.16 * on; px(c, b.x - 3, b.y - 3, 13, hh + 6, b.col);
        c.globalAlpha = 1; px(c, b.x, b.y, 7, hh, '#12081f');
        c.globalAlpha = on;
        for (let k = 0; k < b.n; k++) glyph(c, b.x + 1, b.y + 1 + k * 7, b.seed * 10 + k, b.col);
        if (!mini) { px(c, b.x - 1, b.y - 1, 9, 1, b.col); px(c, b.x - 1, b.y + hh, 9, 1, b.col); }
      });
      c.globalAlpha = 1;
      if (!mini) {
        if (Math.sin(t * 2) > 0) px(c, st.tower, st.top - 13, 1, 1, '#ff4a5a');
        // the hologram: a giant cat looking over the city, winking now and then
        const z = w > 150 ? 3 : 2, hx = R(clamp(w * 0.36, 30, 110)), hy = R(h * 0.2 + Math.sin(t * 0.7) * 2);
        const wink = t % 6 > 5.4, roll = Math.floor(t * 5) % 4;
        const base = G - 40;
        for (let k = 0; k < base - hy - 12 * z; k += 2) { // projector light
          const half = R(z * 7 * (1 - k / (base - hy)));
          c.globalAlpha = 0.1; px(c, hx - half, hy + 12 * z + k, half * 2, 1, '#2de2e6');
        }
        for (let j = 0; j < 12 * z; j++) {
          const slip = (j + R(t * 7)) % 41 === 0 ? 2 : 0; // one line out of place, drifting down
          for (let i = 0; i < 12; i++) {
            const ch = HOLO[Math.floor(j / z)][i];
            const lit = ch === '#' || (ch === 'l' || ch === 'r') && !(wink && ch === 'r' && Math.floor(j / z) === 4);
            c.globalAlpha = lit ? ((j + roll) % 4 === 0 ? 0.45 : 0.9) : j > 2 * z && j < 11 * z && i > 0 && i < 11 ? 0.12 : 0;
            if (c.globalAlpha) px(c, hx - 6 * z + i * z + slip, hy + j, z, 1, ch === '#' ? '#2de2e6' : lit ? '#ff7ac0' : '#2de2e6');
          }
        }
        c.globalAlpha = 1;
      }
      // flying traffic, one direction per lane
      const lanes = mini ? [[4, 1, 30]] : [[h * 0.5, 1, 26], [h * 0.555, -1, 19], [h * 0.61, 1, 34]];
      lanes.forEach(([y, dir, v], l) => {
        const cars = mini ? 3 : Math.max(2, R(w / 45));
        for (let i = 0; i < cars; i++) {
          const run = w + 40, q = (rnd(i + l * 9) * run + t * v * (0.85 + rnd(i + l * 5) * 0.3)) % run;
          const x = dir > 0 ? q - 20 : w + 20 - q, yy = y + Math.sin(t * 1.2 + i * 2) * 1.2;
          for (let k = 1; k < 9; k++) { c.globalAlpha = 0.5 * (1 - k / 9); px(c, x - dir * (3 + k), yy, 1, 1, '#ff3d5a'); }
          c.globalAlpha = 1;
          px(c, x - 3, yy, 7, 2, '#2b1d4c'); px(c, x - 1, yy - 1, 3, 1, NEON[(i + l) % 5]);
          px(c, x + dir * 4, yy, 1, 1, '#fff6d0'); px(c, x - dir * 3, yy, 1, 1, '#ff3d5a');
          c.globalAlpha = 0.25; px(c, dir > 0 ? x + 5 : x - 8, yy, 4, 1, '#fff6d0'); c.globalAlpha = 1;
        }
      });
      if (!mini) {
        // maglev
        const p = event(t, 13, 3.6, 9);
        if (p >= 0) {
          const len = 74, x0 = p * (w + len * 2) - len, y = st.rail - 7;
          for (let i = 0; i < len; i++) {
            const nose = i > len - 7 ? i - (len - 7) : 0;
            px(c, x0 + i, y + nose * 0.6, 1, 6 - nose * 0.6, i % 25 === 24 ? '#4a3a70' : '#c9c2e8');
            if (i % 25 !== 24 && i % 5 < 3 && !nose) px(c, x0 + i, y + 1, 1, 2, '#ffd98a');
          }
          px(c, x0, y + 4, len - 4, 1, '#ff3d9a'); px(c, x0, y + 6, len, 1, '#2de2e6');
        }
        // steam from the stall, and its lantern
        for (let i = 0; i < 5; i++) { const k = (t * 0.35 + i / 5) % 1; c.globalAlpha = 0.45 * (1 - k); disc(c, st.stall + 16 + Math.sin(k * 6 + i) * 2, G - 13 - k * 17, k > 0.5 ? 1 : 0, '#f4e6f4'); }
        c.globalAlpha = 0.25; disc(c, st.stall - 3, G - 16, 4, '#ff5a3d'); c.globalAlpha = 1;
        px(c, st.stall - 4, G - 18, 3, 4, '#ff6a4a'); px(c, st.stall - 3, G - 21, 1, 3, '#3a1a3c');
      }
      // wet street: everything above, upside down, squashed and rippling
      const deep = Math.min(G, (h - G) * 5 + 4), m = mirror.getContext('2d'); // copy that strip once, then draw its rows
      if (mirror.width !== w || mirror.height !== deep) { mirror.width = w; mirror.height = deep; }
      m.drawImage(c.canvas, 0, G - deep, w, deep, 0, 0, w, deep);
      for (let y = 0; y < h - G; y++) {
        const from = G - 4 - y * (mini ? 3 : 5);
        if (from < G - deep) break;
        px(c, 0, G + y, w, 1, '#0b0618');
        c.globalAlpha = 0.8 - (y / (h - G)) * 0.25;
        c.drawImage(mirror, 0, from - (G - deep), w, 1, R(Math.sin(y * 1.3 + t * 1.6) * 1.4), G + y, w, 1);
        c.globalAlpha = 1;
      }
      if (!mini) st.signs.forEach((b, i) => { // each sign's color pooling on the ground
        for (let y = 1; y < h - G; y++) {
          const half = 2 + y * 0.7 + Math.sin(y * 1.9 + t * 1.8 + i) * 1.5;
          c.globalAlpha = 0.34 * (0.72 + 0.28 * Math.sin(t * 0.9 + i * 1.7)) * (y % 2 ? 1 : 0.55);
          px(c, b.x + 3 - half, G + y, R(half * 2), 1, b.col);
        }
      });
      c.globalAlpha = 1;
      // thin rain
      const n = R((w * h) / (mini ? 120 : 330));
      for (let i = 0; i < n; i++) {
        const y = (rnd(i) * h + t * (80 + rnd(i + 9) * 40)) % h, x = (((rnd(i + 300) * w - y * 0.1) % w) + w) % w;
        c.globalAlpha = 0.28; px(c, x, y, 1, 3, i % 3 ? '#a9b8ff' : '#ff9ad0');
      }
      c.globalAlpha = 1;
    },
  };

  // ==== SPACE ====
  const PAW = ['.#.#.', '#.#.#', '.###.', '.###.'];
  const moonFar = (x) => st.hz + 4 - 5 * Math.sin(x * 0.045 + 0.8) - 2.5 * Math.sin(x * 0.11);
  const moonNear = (x) => (mini ? G - 2 : G - 8 - 4 * Math.sin(x * 0.03 + 2.1) - 1.5 * Math.sin(x * 0.09));
  function crater(c, x, y, r, dark, light) {
    for (let j = -1; j <= 1; j++) px(c, x - r + Math.abs(j) * 2, y + j, r * 2 - Math.abs(j) * 4, 1, dark);
    px(c, x - r + 2, y + 2, r * 2 - 4, 1, light); px(c, x + r - 1, y, 2, 1, light);
  }
  const SPACE = {
    ground: () => (mini ? 3 : 10),
    pace: () => 0.75,
    bounce: (t) => Math.abs(Math.sin(t * 2.9)) * 4, // low gravity
    still(c) {
      st.hz = mini ? 13 : G - R(clamp(h * 0.12, 20, 32));
      st.prints = [];
      sky(c, ['#010208', '#050816', '#0b0c28', '#171238'], 0, h);
      // a band of nebula across the sky
      if (!mini) for (let y = 0; y < st.hz; y++) for (let x = 0; x < w; x++) {
        const d = (y - h * 0.5 + (x - w * 0.5) * 0.45) / (h * 0.13);
        const n = Math.sin(x * 0.07 + Math.sin(y * 0.05) * 2) + Math.sin(y * 0.06 - x * 0.03) + Math.sin((x + y) * 0.13) * 0.5;
        const v = Math.exp(-d * d) * (0.42 + n * 0.2);
        if (v > bayer(x, y) + 0.02) px(c, x, y, 1, 1, v > 0.62 ? '#8a4a9c' : n > 0.4 ? '#4a2f7c' : '#21356e');
      }
      stars(c, mini ? 34 : R(w * h / 120), st.hz, '#8d9cc8');
      if (!mini) for (let i = 0; i < 7; i++) { // a few bright ones with points
        const x = R(rnd(i + 41) * w), y = R(rnd(i + 51) * h * 0.6);
        px(c, x - 1, y, 3, 1, '#7f93d6'); px(c, x, y - 1, 1, 3, '#7f93d6'); px(c, x, y, 1, 1, '#ffffff');
      }
      // Earth
      const r = mini ? 5 : R(clamp(w * 0.15, 12, 28)), ex = R(w * (mini ? 0.7 : 0.66)), ey = mini ? 6 : R(h * 0.24);
      for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) {
        const d = Math.hypot(x, y);
        if (d > r + 1.6) continue;
        if (d > r + 0.4) { if (x * 0.8 + y * 0.6 < r * 0.35) px(c, ex + x, ey + y, 1, 1, '#4f9fe0'); continue; }
        const lit = 0.45 - (x * 0.7 + y * 0.5) / r + (bayer(x + 64, y + 64) - 0.5) * 0.25, u = (x / r) * 3.1, q = (y / r) * 3.1;
        const land = Math.sin(u * 1.7 + Math.sin(q * 1.9) * 1.2) + Math.sin(q * 2.1 - u * 0.8) > 0.5;
        const cloud = Math.sin(u * 1.2 + q * 3.4) + Math.sin(q * 5 - u * 1.4) > 1.15 || Math.abs(y) > r * 0.88;
        px(c, ex + x, ey + y, 1, 1, lit < 0 ? '#0a1230' : lit < 0.3 ? (cloud ? '#6d86ac' : land ? '#1f5a48' : '#153a78') : cloud ? '#f4faff' : land ? '#4fae62' : '#2f7fd6');
      }
      if (!mini) { // a ringed neighbour
        const sx = R(w * 0.3), sy = R(h * 0.13);
        line(c, sx - 10, sy + 3, sx + 10, sy - 3, '#a88a6a'); disc(c, sx, sy, 4, '#d9b27c'); px(c, sx - 4, sy + 1, 9, 1, '#b98f5c'); px(c, sx - 3, sy - 2, 7, 1, '#ecd0a0');
        line(c, sx - 10, sy + 4, sx + 2, sy + 1, '#ead0a8');
      }
      // the Moon
      ridge(c, moonFar, '#4a4f66');
      for (let x = 0; x < w; x++) px(c, x, moonFar(x), 1, 1, '#7d849e');
      if (!mini) for (let i = 0; i < w / 24; i++) { const x = i * 24 + rnd(i + 5) * 14; crater(c, R(x), R(moonFar(x)) + 6 + R(rnd(i) * 5), 3 + R(rnd(i + 2) * 2), '#3a3e54', '#6a7088'); }
      ridge(c, moonNear, '#8b90a4');
      for (let x = 0; x < w; x++) px(c, x, moonNear(x), 1, 1, '#c3c8d8');
      for (let i = 0; i < w * 0.7; i++) { const x = rnd(i + 7) * w, y = moonNear(x) + 2 + rnd(i + 77) * (h - moonNear(x)); px(c, x, y, 1 + (i % 2), 1, i % 3 ? '#7a7f94' : '#a4a9bc'); }
      for (let i = 0; i < w / 30; i++) crater(c, R(i * 30 + 8 + rnd(i + 15) * 16), h - 2 - R(rnd(i + 25) * (mini ? 0 : 4)), mini ? 4 : 4 + R(rnd(i + 35) * 3), '#686d82', '#b4b9ca');
      if (mini) return;
      // lander
      const lx = w - 15, ly = G - 1;
      line(c, lx - 6, ly - 8, lx - 11, ly, '#9aa2b8'); line(c, lx + 6, ly - 8, lx + 11, ly, '#9aa2b8'); px(c, lx - 13, ly, 5, 1, '#c3c8d8'); px(c, lx + 9, ly, 5, 1, '#c3c8d8');
      px(c, lx - 8, ly - 12, 17, 7, '#d9a441'); px(c, lx - 8, ly - 9, 17, 1, '#a87424'); for (let i = -7; i < 9; i += 4) px(c, lx + i, ly - 12, 1, 7, '#f0c768');
      px(c, lx - 2, ly - 5, 5, 3, '#5a6074');
      px(c, lx - 6, ly - 21, 13, 9, '#c9cfdd'); px(c, lx - 4, ly - 23, 9, 2, '#aab2c4'); px(c, lx + 3, ly - 21, 4, 9, '#9aa2b8');
      px(c, lx - 4, ly - 19, 4, 4, '#1a2440'); px(c, lx - 4, ly - 19, 2, 1, '#8fd0ff');
      px(c, lx + 4, ly - 29, 1, 6, '#9aa2b8'); px(c, lx + 2, ly - 30, 5, 1, '#e4e8f2');
      // flagpole; the flag itself is drawn moving
      st.flag = [R(clamp(w * 0.24, 20, 60)), G - 25];
      px(c, st.flag[0], st.flag[1], 1, 25, '#e4e8f2');
    },
    move(c, t) {
      twinkle(c, t, mini ? 6 : 30, st.hz - 4);
      const s1 = event(t, 9, 0.9, 5);
      if (s1 >= 0 && !mini) for (let k = 0; k < 9; k++) { c.globalAlpha = (1 - k / 9) * (1 - s1); px(c, w * 0.35 + s1 * 36 - k * 2, h * 0.36 + s1 * 14 - k * 0.8, 1, 1, '#ffffff'); }
      c.globalAlpha = 1;
      if (!mini) {
        // space station, gliding by with its solar wings
        const x = ((t * 2.6 + w * 0.2) % (w + 60)) - 30, y = h * 0.43 + Math.sin(t * 0.15) * 4;
        px(c, x - 14, y - 3, 8, 7, '#2f5aa8'); px(c, x + 7, y - 3, 8, 7, '#2f5aa8');
        [-12, -9, 9, 12].forEach((i) => px(c, x + i, y - 3, 1, 7, '#7fa6e8')); px(c, x - 14, y, 29, 1, '#c3c8d8');
        px(c, x - 4, y - 2, 9, 4, '#e4e8f2'); px(c, x - 4, y + 1, 9, 1, '#9aa2b8'); px(c, x, y + 2, 2, 3, '#aab2c4');
        if (Math.sin(t * 2.5) > 0.4) px(c, x + 2, y - 3, 1, 1, '#ff5a4a');
        // a launch from beyond the hills, every so often
        const p = event(t, 27, 7, 18);
        if (p >= 0) {
          const k = p * p, rx = w * 0.46 + k * w * 0.16, ry = st.hz + 14 - k * (st.hz + 50);
          for (let i = 0; i < 46; i++) {
            const b = i / 46, py = ry + 9 + i * 2.2, qx = rx - (py - ry) * 0.06 + Math.sin(i * 1.7) * (1 + b * 2.5);
            if (py > moonFar(clamp(R(qx), 0, w))) break;
            c.globalAlpha = (1 - b) * 0.7; disc(c, qx, py, 1 + R(b * 2.4), i < 5 ? '#ffb45a' : '#b9bfd2');
          }
          c.globalAlpha = 1;
          const clip = (yy, xx, ww, hh, col) => { for (let j = 0; j < hh; j++) if (ry + yy + j < moonFar(R(clamp(rx, 0, w)))) px(c, rx + xx, ry + yy + j, ww, 1, col); };
          clip(-7, 0, 1, 2, '#e0483f'); clip(-5, -1, 3, 3, '#e0483f'); clip(-2, -2, 5, 9, '#f4f6fb'); clip(-2, 1, 2, 9, '#c3c8d8'); clip(0, -1, 2, 2, '#2f7fd6'); clip(4, -4, 2, 4, '#e0483f'); clip(4, 3, 2, 4, '#e0483f');
          clip(7, -1, 3, 2 + (Math.floor(t * 10) % 2), '#ffd75a');
        }
        // rover pottering about in the middle distance
        const q = (t * 0.022) % 2, going = q < 1, vx = w * 0.3 + (going ? q : 2 - q) * w * 0.4, vy = moonNear(R(vx)) - 1;
        px(c, vx - 5, vy - 4, 11, 2, '#d9dde8'); px(c, vx - 5, vy - 2, 11, 1, '#8b90a4');
        [-5, -1, 4].forEach((i) => { px(c, vx + i, vy - 1, 2, 2, '#23283a'); });
        px(c, vx + (going ? 3 : -3), vy - 8, 1, 4, '#c3c8d8'); px(c, vx + (going ? 3 : -4), vy - 9, 2, 2, '#e4e8f2'); px(c, vx + (going ? 5 : -5), vy - 9, 1, 1, '#7fe0ff');
        if (Math.sin(t * 3) > 0) px(c, vx + (going ? -4 : 4), vy - 5, 1, 1, '#ff5a4a');
        // the flag of Meowch: held out by a rod, barely trembling
        const [fx, fy] = st.flag;
        for (let i = 0; i < 13; i++) px(c, fx + 1 + i, fy + R(Math.sin(i * 0.6 + t * 0.8) * 0.6), 1, 9, i % 13 ? '#5a4fd0' : '#7f76ec');
        sprite(c, PAW, fx + 5, fy + 2 + R(Math.sin(4 + t * 0.8) * 0.6), { '#': '#ffffff' });
      }
      // footprints, slowly fading
      const p = P.catPos && P.catPos();
      if (p && !reduceMotion) {
        const x = catX(), back = x - p.dir * 4, prev = st.prints[st.prints.length - 1];
        if (!prev || Math.abs(prev[0] - back) > 4) st.prints.push([back, t, st.prints.length % 2]);
        if (st.prints.length > 40) st.prints.shift();
      }
      st.prints.forEach(([x, when, side]) => { const a = 1 - (t - when) / 24; if (a > 0) { c.globalAlpha = a * 0.8; px(c, x, G + (mini ? 0 : side * 2), 2, 1, '#555a6e'); } });
      c.globalAlpha = 1;
    },
  };

  // ==== BREAKING BAD ====
  const RV = [
    '......................gg............',
    '...wwwwwwwwwwwwwwwwwwwwwwwwwwwww....',
    '..wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww..',
    '..wccccccccccccccccccccccccccccccw..',
    '..wccccccccccccccccccccccccccccccc..',
    '..wcbbbbbbcccbbbbbbbccddddcccbbbbbc.',
    '..wcbllbbbcccbllbbbbccdbbdcccbllbbb.',
    '..wcbbbbbbcccbbbbbbbccdbbdcccbbbbbb.',
    '..wccccccccccccccccccccddddcccccccccc'.slice(0, 36),
    '..wooooooooooooooooooodddddoooooooooo'.slice(0, 36),
    '..wrrrrrrrrrrrrrrrrrrrddddrrrrrrrrrrr'.slice(0, 36),
    '..wcccccccccccccccccccddddccccccccccy'.slice(0, 36),
    '..wcccckkkkkcccccccccccddddckkkkkcccc'.slice(0, 36),
    '..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk'.slice(0, 36),
    '......kgggk.................kgggk...',
    '......kgggk.................kgggk...',
    '.......kkk...................kkk....',
  ];
  const RV_PAL = { w: '#fbf6e6', c: '#e6dcc0', b: '#31515e', l: '#9fd0d8', d: '#c9bb98', o: '#d9862e', r: '#a8482a', k: '#26221e', g: '#8f8a80', y: '#ffe27a' };
  // Meowch's young partner: beanie, baggy hoodie, jeans. Faces right.
  const KID = {
    sit: ['...f.bb.f.', '...fbbbbf.', '...BBBBBB.', '...fefeff.', '...ffffff.', '..hhhhhh..', '..hhyyhh..', '.fhhyyhh..', 'f.jjjjjj..', '.ffss.ss..'],
    walk1: ['......f.bb.f', '......fbbbbf', 'f.....BBBBBB', 'f.....fefeff', '.f....ffffff', '.hhhhhhhhh..', '.hhhyyhhhh..', '.hhhhhhhhh..', '.jj.....jj..', '.ss.....ss..'],
    walk2: ['......f.bb.f', '......fbbbbf', '......BBBBBB', 'ff....fefeff', '..f...ffffff', '.hhhhhhhhh..', '.hhhyyhhhh..', '.hhhhhhhhh..', '..jj...jj...', '..ss...ss...'],
  };
  const KID_PAL = { f: '#f7d9ae', b: '#30343f', B: '#4d5464', e: '#2468b8', h: '#c2322e', y: '#ffd23f', j: '#3f5788', s: '#f7f5ee' };
  const YO = ['#.#.###.#', '#.#.#.#.#', '.#..#.#.#', '.#..#.#..', '.#..###.#'];
  const LETTERS = { M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], e: ['.....', '.##..', '####.', '#....', '.###.'], O: ['.###.', '#...#', '#...#', '#...#', '.###.'], w: ['.....', '#...#', '#.#.#', '#.#.#', '.#.#.'] };
  const mesa = (x, from, seed) => { // flat tops with steep sides
    const v = Math.sin(x * 0.034 + seed) + 0.45 * Math.sin(x * 0.081 + seed * 2);
    return v > 0.35 ? 1 : v > 0.05 ? (v - 0.05) / 0.3 : from;
  };
  function cactus(c, x, y, size) {
    px(c, x, y - size, 3, size, '#4f7a3f'); px(c, x, y - size, 1, size, '#6f9c52');
    px(c, x - 3, y - R(size * 0.65), 3, 2, '#4f7a3f'); px(c, x - 4, y - R(size * 0.65) - 4, 2, 6, '#5f8a48');
    px(c, x + 3, y - R(size * 0.45), 3, 2, '#4f7a3f'); px(c, x + 5, y - R(size * 0.45) - 5, 2, 7, '#5f8a48');
  }
  const BREAKINGBAD = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 14 : G - R(clamp(h * 0.12, 20, 32));
      sky(c, ['#3d8aa8', '#6fb0b8', '#b4cfae', '#ecd994', '#f5bd62'], 0, st.hz + 2);
      const tall = mini ? 7 : 20;
      ridge(c, (x) => st.hz - mesa(x, 0, 1.1) * tall, '#c98a62'); // far mesas, with strata
      for (let x = 0; x < w; x++) { const y = st.hz - mesa(x, 0, 1.1) * tall; for (let k = 3; k < tall; k += 5) if (y + k < st.hz) px(c, x, y + k, 1, 1, '#b57552'); }
      if (!mini) {
        ridge(c, (x) => st.hz + 4 - mesa(x, 0, 4.2) * 15, '#a85f3e');
        for (let x = 0; x < w; x++) { const y = st.hz + 4 - mesa(x, 0, 4.2) * 15; px(c, x, y, 1, 1, '#d08a5a'); for (let k = 4; k < 15; k += 4) if (y + k < st.hz + 4) px(c, x, y + k, 1, 1, '#8f4c32'); }
      }
      ridge(c, (x) => st.hz + (mini ? 1 : 5) + Math.sin(x * 0.06), '#d9a45c');
      ridge(c, (x) => G - (mini ? 2 : 7) + Math.sin(x * 0.045 + 1), '#c98c48');
      for (let i = 0; i < w * 0.8; i++) { const y = st.hz + 7 + rnd(i + 90) * (h - st.hz); if (y < h) px(c, rnd(i) * w, y, 1 + R(rnd(i + 4) * 3), 1, i % 3 ? '#b5783a' : '#ecc07a'); }
      for (let i = 0; i < w / 11; i++) { // scrub
        const x = R(rnd(i + 61) * w), y = R((mini ? G - 1 : st.hz + 9) + rnd(i + 62) * (mini ? 0 : G - st.hz - 14));
        px(c, x, y, 4, 2, '#7d8a4a'); px(c, x + 1, y - 1, 2, 1, '#98a55c');
      }
      if (mini) { cactus(c, R(w * 0.12), G, 9); cactus(c, w - 12, G, 11); return; }
      // power line marching into the distance
      for (let i = 0, px0 = -8, py0 = 0; i < 6; i++) {
        const k = Math.pow(0.72, i), x = R(w * 0.95 - (1 - k) * w * 0.62), y = R(st.hz + 5 + 5 * k), tallP = R(44 * k);
        px(c, x, y - tallP, Math.max(1, R(2 * k)), tallP, '#5c4030'); px(c, x - R(5 * k), y - tallP + R(3 * k), R(11 * k), 1, '#5c4030');
        if (i) for (let j = 0; j <= 20; j++) { const u = j / 20; px(c, px0 + (x - px0) * u, py0 + (y - tallP - py0) * u + Math.sin(u * Math.PI) * 5 * k + 2, 1, 1, '#6f5240'); }
        px0 = x; py0 = y - tallP;
      }
      st.rv = [R(clamp(w * 0.24, 14, 70)), G - 4 - RV.length];
      // element tiles on posts: Me Ow
      const bx = w - 29, by = G - 33;
      px(c, bx + 4, by + 13, 2, 20, '#5c4030'); px(c, bx + 21, by + 13, 2, 20, '#5c4030');
      [['M', 'e'], ['O', 'w']].forEach((pair, i) => {
        const x = bx + i * 14;
        px(c, x - 1, by - 1, 14, 15, '#16301a'); px(c, x, by, 12, 13, '#2f7a3f'); px(c, x, by, 12, 1, '#5fb06a');
        pair.forEach((ch, j) => sprite(c, LETTERS[ch], x + 1 + j * 5 + (j && i ? 0 : j), by + 5, { '#': '#f4fbe8' }));
        px(c, x + 8, by + 2, 1, 1, '#bfe0b8'); px(c, x + 10, by + 2, 1, 1, '#bfe0b8');
      });
      cactus(c, w - 40, G - 7, 15);
    },
    spot: () => (mini ? null : st.rv[0] + 44), // by the RV door
    move(c, t) {
      if (!mini) {
        const sx = R(w * 0.7), sy = R(h * 0.2), r = R(clamp(w * 0.08, 8, 14));
        for (let k = 3; k > 0; k--) { c.globalAlpha = 0.13; disc(c, sx, sy, r + k * 4, '#fff3c0'); }
        c.globalAlpha = 1; disc(c, sx, sy, r, '#fff6d0');
        for (let i = 0; i < 4; i++) { // long flat clouds
          const x = ((rnd(i + 14) * (w + 60) + t * (0.8 + i * 0.3)) % (w + 60)) - 30, y = R(h * (0.1 + i * 0.12));
          px(c, x - 12, y, 26, 2, '#f7f2dc'); px(c, x - 6, y - 2, 13, 2, '#fdfaf0'); px(c, x - 9, y + 2, 18, 1, '#dfdcbc');
        }
        for (let i = 0; i < 3; i++) { // buzzards, circling
          const a = t * 0.5 + i * 2.1, x = w * 0.42 + Math.cos(a) * (15 + i * 5), y = h * 0.42 + Math.sin(a) * (5 + i), f = Math.sin(t * 3 + i * 2) > 0.6 ? 1 : 0;
          px(c, x - 4, y - f, 3, 1, '#3a2a24'); px(c, x - 1, y, 3, 1, '#3a2a24'); px(c, x + 2, y - f, 3, 1, '#3a2a24');
        }
        // the RV: steam from the vent, and a wobble when things get busy inside
        const busy = t % 8 > 6.6, [rx, ry0] = st.rv, ry = ry0 + (busy && Math.floor(t * 9) % 2 ? -1 : 0);
        for (let i = 0; i < 9; i++) {
          const k = (t * 0.2 + i / 9) % 1;
          c.globalAlpha = 0.6 * (1 - k); disc(c, rx + 23 + k * 13 + Math.sin(k * 7 + i) * 2, ry - k * 34, 1 + R(k * 3), i % 3 ? '#f4f4e4' : '#d4ecc4');
        }
        c.globalAlpha = 0.25; px(c, rx + 2, ry0 + RV.length, 34, 2, '#3a2010'); c.globalAlpha = 1;
        sprite(c, RV, rx, ry, RV_PAL);
        // pizza night: it sails in, lands on the roof, and slides off a while later
        const p = event(t, 24, 13, 19);
        if (p >= 0) {
          const land = clamp(p / 0.1, 0, 1), fall = clamp((p - 0.93) / 0.07, 0, 1);
          const x = rx + 12 - (1 - land) * 46 - fall * 16, y = ry - 1 - Math.sin(land * Math.PI) * 24 + (1 - land) * 14 + fall * fall * 18;
          const flat = land === 1 && !fall;
          if (flat) { px(c, x - 5, y, 11, 1, '#c98a3c'); px(c, x - 4, y - 1, 9, 1, '#f2c14e'); px(c, x - 2, y - 1, 2, 1, '#c93a2e'); px(c, x + 2, y - 1, 2, 1, '#c93a2e'); }
          else { const sq = Math.abs(Math.cos(t * 7)); for (let j = -4; j <= 4; j++) { const half = R(Math.sqrt(20 - j * j)); px(c, x - half, y + j * Math.max(0.35, sq), half * 2 + 1, 1, '#c98a3c'); if (Math.abs(j) < 4) px(c, x - half + 1, y + j * Math.max(0.35, sq), half * 2 - 1, 1, j % 2 ? '#f2c14e' : '#e0552e'); } }
        }
      }
      // tumbleweed
      const q = event(t, 12, 6.5, 7);
      if (q >= 0) {
        const x = q * (w + 24) - 12, r = mini ? 2 : 4, y = G - r - Math.abs(Math.sin(q * 15)) * (mini ? 4 : 9);
        for (let i = 0; i < 26; i++) { const a = i * 2.4 + q * 26, d = r * (0.45 + 0.6 * rnd(i)); px(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 1, 1, i % 3 ? '#9a6a36' : '#6f4a24'); }
      }
      // the kitten tags along behind Meowch, and has one thing to say
      const step = follow(16, 0.85);
      if (st.pal != null) {
        const moving = Math.abs(step) > 0.15, pose = moving ? (Math.floor(t * 8) % 2 ? 'walk1' : 'walk2') : 'sit', cx = catX();
        const flip = moving ? step < 0 : st.pal > cx; // looks up at Meowch when sitting
        const x = R(st.pal), rows = KID[pose];
        sprite(c, rows, x - 5, G - rows.length, KID_PAL, flip);
        if (!moving && Math.sin(t * 0.9) > 0.985) px(c, x + (flip ? -3 : -1), G - 7, 4, 1, KID_PAL.f); // blink
        if (!moving && t % 9 < 1.7) {
          const up = G - rows.length - 9;
          px(c, x - 6, up, 13, 8, '#0c0f08'); px(c, x, up + 8, 2, 1, '#0c0f08');
          sprite(c, YO, x - 4, up + 2, { '#': '#f7f5ee' });
        }
      }
      // dust on the breeze
      for (let i = 0; i < w * 0.14; i++) { c.globalAlpha = 0.45; px(c, (rnd(i + 70) * w + t * (9 + rnd(i) * 14)) % w, h - 1 - rnd(i + 30) * (mini ? 8 : 24), 2, 1, '#f4d494'); }
      c.globalAlpha = 1;
    },
  };

  // ==== X-MEN ====
  const STORM = ['...wwww....', '..wwwwwww..', '.wwffff....', 'wwwfefe....', '.w.ffff....', '..kkkkk....', '.ckkykkff..', 'cckkkkk....', 'cc.kkk.....', '.c.kkk.....', '...k.k.....'];
  const CYCLOPS = ['.f....f.', '.bbbbbb.', '.brrrrb.', '.ffffff.', '..bbbb..', '..byyb..', '..yyyy..', '..bbbb..', '..b..b..', '..y..y..'];
  const JET = ['kk..................', '.kkk......kkk.......', '..kkkkkkkkkkkkkkkk..', 'okkkkkkkkkkkkkkggkkk', '..kkkkkkkkkkkkkk....', '....kkkkk...........'];
  const treeline = (x) => st.hz + 5 - 4 * Math.abs(Math.sin(x * 0.19)) - 3 * Math.abs(Math.sin(x * 0.083 + 1));
  function robot(c, x, top) {
    const p = '#75408f', d = '#53306e', l = '#9a62b2', b = '#3f4a8c';
    px(c, x - 17, top + 14, 35, 10, p); px(c, x - 17, top + 14, 35, 1, l); // shoulders
    px(c, x - 21, top + 16, 8, 34, p); px(c, x + 14, top + 16, 8, 34, d); // arms
    px(c, x - 21, top + 16, 1, 34, l); px(c, x - 22, top + 40, 10, 9, b); px(c, x + 13, top + 40, 10, 9, b);
    px(c, x - 11, top + 24, 23, 70, d); px(c, x - 11, top + 24, 3, 70, p); px(c, x - 8, top + 30, 17, 2, b); px(c, x - 8, top + 34, 17, 2, b);
    disc(c, x, top + 21, 4, '#2a1a40'); st.core = [x, top + 21];
    px(c, x - 3, top + 11, 7, 3, d);
    px(c, x - 7, top, 15, 12, p); px(c, x - 7, top, 2, 12, l); px(c, x - 5, top - 2, 11, 2, p); px(c, x - 1, top - 4, 3, 4, l); // head and crest
    px(c, x - 4, top + 4, 9, 7, '#b99ac8'); px(c, x + 3, top + 4, 2, 7, '#94749f'); px(c, x - 2, top + 9, 5, 1, d);
    st.eyes = [x, top + 5];
  }
  function school(c, x, y, z) { // z: 2 full size, 1 for phones
    const ww = 20 * z, hh = 7 * z;
    px(c, x - ww, y - hh, ww * 2, hh, '#5e3a4e'); px(c, x - ww, y - hh, ww * 2, 1, '#8a5a68');
    for (let i = 0; i < 4 * z; i++) px(c, x - ww + i, y - hh - i, ww * 2 - i * 2, 1, '#2f2140');
    [-ww + 2 * z, ww - 8 * z].forEach((o) => { px(c, x + o, y - hh - 3 * z, 6 * z, hh + 3 * z, '#6c4456'); for (let i = 0; i < 3 * z; i++) px(c, x + o + i, y - hh - 3 * z - i, 6 * z - i * 2, 1, '#2f2140'); });
    for (let i = -ww + 3 * z; i < ww - 2; i += 3 * z) for (let k = 0; k < 2; k++) px(c, x + i, y - hh + 1 + k * 3 * z, z, z + (z > 1 ? 1 : 0), (i + k) % 4 ? '#ffd98a' : '#c98a5a');
    px(c, x - 4 * z, y - hh + z, 8 * z, hh - z, '#73495a'); for (let i = -4; i < 4; i += 2) px(c, x + i * z, y - hh + 2 * z, 1, hh - 2 * z, '#e6cfc0'); // porch columns
    px(c, x - z, y - 3 * z, 2 * z, 3 * z, '#3a2230'); px(c, x - 5 * z, y - hh + z, 10 * z, 1, '#e6cfc0');
  }
  const XMEN = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 14 : G - R(clamp(h * 0.12, 20, 30));
      sky(c, ['#15103c', '#3d1f6c', '#8a357c', '#e0655f', '#ffb86a'], 0, st.hz + 4);
      if (!mini) {
        stars(c, 36, h * 0.3, '#a596cc');
        robot(c, R(w * 0.76), st.hz - R(clamp(h * 0.24, 50, 72)));
      }
      ridge(c, treeline, '#2a2348');
      ridge(c, (x) => st.hz + (mini ? 2 : 8) + 2 * Math.sin(x * 0.04 + 1), '#2f5548');
      st.home = R(clamp(w * 0.38, 26, 90));
      if (mini) { school(c, R(w * 0.28), G - 1, 1); ridge(c, () => G - 1, '#3f7350'); return; }
      school(c, st.home, st.hz + 9, 2);
      ridge(c, (x) => G - 6 + Math.sin(x * 0.05), '#3f7350');
      for (let i = 0; i < w * 0.8; i++) { const y = G - 5 + rnd(i + 90) * 14; px(c, rnd(i) * w, y, 1, 1 + (i % 2), i % 3 ? '#34624a' : '#5f9465'); }
      // drive from the front door
      for (let y = st.hz + 9; y < G - 5; y++) { const k = (y - st.hz - 9) / 14; px(c, st.home - 2 - k * 6, y, 5 + R(k * 12), 1, '#a58a7c'); }
      // gate pillar with the school crest: a paw
      const gx = w - 14;
      px(c, gx, G - 26, 11, 27, '#8d7a80'); px(c, gx, G - 26, 2, 27, '#b3a0a2'); px(c, gx - 1, G - 28, 13, 3, '#a8959a'); px(c, gx + 3, G - 31, 5, 3, '#8d7a80');
      for (let y = G - 20; y < G; y += 5) px(c, gx, y, 11, 1, '#6d5c66');
      disc(c, gx + 5, G - 16, 4, '#2f3f86'); sprite(c, PAW, gx + 3, G - 18, { '#': '#ffd23a' });
      st.scott = [st.home + 27, st.hz + 5];
      sprite(c, CYCLOPS, st.scott[0] - 4, st.scott[1] - 2, { f: '#e2b184', b: '#2f56b8', r: '#ff3b3b', y: '#ffd23a' });
    },
    move(c, t) {
      if (!mini) {
        twinkle(c, t, 8, h * 0.25);
        const [ex, ey] = st.eyes, [bx, by] = st.core, look = R(Math.sin(t * 0.5) * 1.3);
        px(c, ex - 3 + look, ey, 2, 2, '#ffe27a'); px(c, ex + 2 + look, ey, 2, 2, '#ffe27a');
        c.globalAlpha = 0.5 + 0.3 * Math.sin(t * 1.6); disc(c, bx, by, 3, '#ff8a5a'); c.globalAlpha = 1; px(c, bx - 1, by - 1, 2, 2, '#ffe6b0');
        // it sweeps the grounds with a search beam
        const aim = w * 0.45 + Math.sin(t * 0.5) * w * 0.3;
        for (let k = 0; k < 1; k += 0.012) { const x = ex + (aim - ex) * k, y = ey + 2 + (G - 6 - ey) * k, half = 1 + k * 7; for (let i = -R(half); i <= half; i++) if (bayer(R(x) + i, R(y)) < 0.1) px(c, x + i, y, 1, 1, '#ffe9a0'); }
        // jet
        const j = event(t, 21, 5, 12);
        if (j >= 0) { const x = j * (w + 60) - 30, y = h * 0.16 - j * 8; for (let i = 0; i < 14; i++) { c.globalAlpha = 0.4 * (1 - i / 14); px(c, x - 12 - i * 2, y + 1, 2, 1, '#ffd0a0'); } c.globalAlpha = 1; sprite(c, JET, x - 10, y - 2, { k: '#1a1c34', g: '#7fc4e8', o: '#ff9a4a' }); }
        // Storm, riding the wind; one slow swell of lightning when she calls it
        const sx = R(w * 0.42 + Math.sin(t * 0.4) * 7), sy = R(h * 0.36 + Math.sin(t * 0.9) * 3), z = event(t, 18, 1.8, 11);
        [[-9, 0, 5], [0, -2, 7], [10, 0, 5]].forEach(([o, u, r]) => disc(c, sx + o, sy - 22 + u, r, '#4a3a70'));
        if (z >= 0) {
          c.globalAlpha = Math.sin(z * Math.PI) * 0.8;
          for (let k = 1, x = sx + 8, y = sy - 17; k <= 9; k++) {
            const u = k / 9, j = k < 9 ? 6 : 0, nx = sx + 8 + (ex - sx - 8) * u + (rnd(k + 4) - 0.5) * j, ny = sy - 17 + (ey - 6 - sy + 17) * u + (rnd(k + 14) - 0.5) * j;
            line(c, x, y, nx, ny, '#eaf0ff'); x = nx; y = ny;
          }
          c.globalAlpha = 1;
        }
        sprite(c, STORM, sx - 5, sy - 5, { w: '#ffffff', f: '#8a5a3c', e: '#dff2ff', k: '#1f1f38', y: '#ffd23a', c: '#b9bfe0' });
        // Cyclops lets one go
        const q = event(t, 12, 1.5, 8.5);
        if (q >= 0) {
          const [cx, cy] = st.scott, reach = clamp(q / 0.25, 0, 1), fade2 = q > 0.75 ? (1 - q) / 0.25 : 1;
          const tx = cx + 3 + (bx - cx - 3) * reach, ty = cy + (by - cy) * reach;
          c.globalAlpha = 0.35 * fade2; line(c, cx + 3, cy - 1, tx, ty - 1, '#ff3b3b', 3);
          c.globalAlpha = fade2; line(c, cx + 3, cy, tx, ty, '#ffb0a0');
          if (reach === 1) for (let i = 0; i < 12; i++) { const a = rnd(i) * TAU, d = 2 + ((q * 7 + rnd(i + 5)) % 1) * 9; px(c, bx + Math.cos(a) * d, by + Math.sin(a) * d, 1, 1, i % 2 ? '#ffe27a' : '#ff7a4a'); }
          c.globalAlpha = 1;
        }
      }
      // leaves on the wind
      for (let i = 0; i < w * (mini ? 0.06 : 0.12); i++) {
        const y = (rnd(i + 8) * h + t * (3 + rnd(i) * 4)) % h, x = (rnd(i + 50) * w + t * 7 + Math.sin(t * 1.4 + i) * 4) % w;
        px(c, x, y, i % 3 ? 1 : 2, 1, i % 2 ? '#e08a4a' : '#c9583f');
      }
    },
  };

  // ==== RESIDENT EVIL ====
  const ZOMBIE = {
    a: ['..f..f......', '..ffff......', '..fefe......', '..fffm......', '...ttttfff..', '...tft......', '...ttttfff..', '...ttt......', '...p.p......', '..pp.pp.....'],
    b: ['...f..f.....', '...ffff.....', '...fefe.....', '...fffm.....', '...ttttfff..', '...tft......', '...tttt.fff.', '...ttt......', '...pp.......', '...pp.p.....'],
  };
  function deadTree(c, x, y, size, col) {
    const arm = (x0, y0, a, len, thick, n) => {
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
      line(c, x0, y0, x1, y1, col, thick);
      if (n) { arm(x1, y1, a - 0.5 - rnd(n + x) * 0.3, len * 0.7, Math.max(1, thick - 1), n - 1); arm(x1, y1, a + 0.45 + rnd(n + y) * 0.3, len * 0.66, Math.max(1, thick - 1), n - 1); }
    };
    arm(x, y, -Math.PI / 2 - 0.1, size, 3, 4);
  }
  function manor(c, x, y) {
    const wall = '#1b2025', roof = '#101417', edge = '#39424a';
    px(c, x - 30, y - 24, 60, 24, wall); px(c, x - 30, y - 24, 60, 1, edge);
    for (let i = 0; i < 11; i++) px(c, x - 32 + i * 1.6, y - 24 - i, 64 - R(i * 3.2), 1, roof);
    [[-30, 42], [18, 36], [-6, 46]].forEach(([o, tall], k) => {
      px(c, x + o, y - tall, 12, tall, wall); px(c, x + o, y - tall, 1, tall, edge);
      for (let i = 0; i < 12; i++) px(c, x + o - 1 + i * 0.6, y - tall - i, 14 - R(i * 1.2), 1, roof);
      px(c, x + o + 5, y - tall - 15, 1, 4, edge);
      px(c, x + o + 4, y - tall + 5, 4, 6, k === 1 ? '#e8b85a' : '#0c0f12'); px(c, x + o + 5, y - tall + 5, 1, 6, roof);
      px(c, x + o + 4, y - tall + 17, 4, 5, k === 2 ? '#c9964a' : '#0c0f12');
    });
    [-15, 9].forEach((o) => px(c, x + o, y - 17, 4, 6, o > 0 ? '#e8b85a' : '#0c0f12')); px(c, x + 13, y - 9, 3, 5, '#0c0f12');
    px(c, x - 4, y - 9, 8, 9, '#4a3020'); px(c, x, y - 9, 1, 9, '#22150e'); px(c, x - 6, y - 11, 12, 2, edge); px(c, x - 7, y - 1, 14, 2, '#4a525a');
    st.window = [x + 9, y - 17];
  }
  const RESIDENTEVIL = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 13 : G - R(clamp(h * 0.1, 18, 28));
      sky(c, ['#07090c', '#0f161b', '#1a2629', '#2c3b38', '#43534a'], 0, st.hz + 4);
      if (!mini) {
        const r = R(clamp(w * 0.13, 11, 24)), mx = R(w * 0.68), my = R(h * 0.24);
        for (let k = 4; k > 0; k--) { c.globalAlpha = 0.06; disc(c, mx, my, r + k * 5, '#d8e0c0'); }
        c.globalAlpha = 1; disc(c, mx, my, r, '#cfd2b4'); disc(c, mx - 1, my - 1, r - 2, '#e2e3c8');
        [[-0.4, -0.2, 3], [0.3, 0.35, 4], [0.1, -0.5, 2], [-0.3, 0.5, 2]].forEach(([a, b, q]) => disc(c, mx + a * r, my + b * r, q, '#c3c6a6'));
      }
      ridge(c, (x) => st.hz - 3 * Math.abs(Math.sin(x * 0.17)) - 4 * Math.sin(x * 0.03 + 0.5), '#141b1c');
      if (!mini) manor(c, R(clamp(w * 0.42, 42, 110)), st.hz + 6);
      ridge(c, (x) => st.hz + (mini ? 0 : 5) + Math.sin(x * 0.05), '#20291f');
      if (!mini) {
        deadTree(c, w - 9, G - 4, 15, '#0d1112');
        for (let i = 0; i < w / 26; i++) { // headstones
          const x = R(i * 26 + 12 + rnd(i + 3) * 12), y = R(st.hz + 12 + rnd(i + 13) * 4), tall = 7 + R(rnd(i) * 3);
          px(c, x, y - tall, 6, tall, '#4a5450'); px(c, x + 1, y - tall - 1, 4, 1, '#4a5450'); px(c, x, y - tall, 1, tall, '#6b7770'); px(c, x + 2, y - tall + 2, 2, 1, '#2f3734'); px(c, x + 1, y - tall + 4, 4, 1, '#2f3734');
        }
      } else [0.16, 0.42, 0.74].forEach((k) => { const x = R(w * k); px(c, x, G - 8, 5, 7, '#4a5450'); px(c, x + 1, G - 9, 3, 1, '#6b7770'); });
      const y0 = G - (mini ? 1 : 3);
      ridge(c, () => y0, '#33372f'); px(c, 0, y0, w, 1, '#50564a');
      for (let i = 0; i < w * 0.5; i++) px(c, rnd(i) * w, y0 + 1 + rnd(i + 40) * (h - y0), 3 + R(rnd(i + 8) * 3), 1, i % 2 ? '#282c26' : '#444a3e'); // cobbles
      if (mini) return;
      // a safe spot: typewriter and lamp on a little table
      const x = st.safe = clamp(R(w * 0.3), 24, 64);
      px(c, x - 10, G - 9, 21, 2, '#7a4e30'); px(c, x - 9, G - 7, 2, 8, '#573620'); px(c, x + 8, G - 7, 2, 8, '#573620');
      px(c, x - 7, G - 14, 10, 5, '#2b2f33'); px(c, x - 6, G - 12, 8, 1, '#8b9298'); px(c, x - 5, G - 18, 6, 4, '#ece6d2'); px(c, x - 4, G - 16, 4, 1, '#8a857c'); px(c, x - 8, G - 15, 12, 1, '#4a5056');
      px(c, x + 6, G - 13, 3, 4, '#b98a3c');
      // herbs in pots
      [[w - 27, '#5fae4a'], [w - 19, '#c9483f']].forEach(([hx, col]) => { px(c, hx, G - 4, 6, 5, '#9a5534'); px(c, hx - 1, G - 5, 8, 1, '#b86c44'); px(c, hx + 2, G - 11, 1, 6, '#3f7a34'); [[0, -8], [4, -9], [1, -12], [4, -12], [-1, -10]].forEach(([a, b]) => px(c, hx + a, G + b, 2, 2, col)); });
    },
    spot: () => (mini ? null : st.safe + 22),
    move(c, t) {
      const p = P.catPos && P.catPos(), cx = catX();
      if (!mini) {
        // someone, or something, passes behind the lit window
        const v = event(t, 11, 3, 6), [wx, wy] = st.window;
        if (v >= 0) { const o = R(v * 6) - 1; for (let i = 0; i < 2; i++) if (o + i >= 0 && o + i < 4) px(c, wx + o + i, wy + 1, 1, 5, '#2a1c10'); }
        // crows: two sit in the tree, now and then one goes round the moon
        const f = event(t, 19, 7, 14);
        if (f >= 0) { const x = w + 8 - f * (w + 20), y = h * 0.4 - Math.sin(f * Math.PI) * h * 0.16, up = Math.floor(t * 6) % 2; px(c, x - 1, y, 4, 2, '#07090a'); px(c, x - 3, y - up * 2, 3, 1, '#07090a'); px(c, x + 3, y - up * 2, 3, 1, '#07090a'); }
        [[w - 21, G - 41], [w - 6, G - 47]].forEach(([x, y], i) => { px(c, x, y, 4, 2, '#07090a'); px(c, x - 1, y - 1, 2, 2, '#07090a'); px(c, x + 3, y + 1, 2, 1, '#07090a'); if (Math.sin(t * 0.8 + i * 2) > -0.8) px(c, x - 1, y - 1, 1, 1, '#ff5a4a'); });
      }
      // fog in layers, behind everyone
      c.globalAlpha = 0.45;
      for (let l = 0; l < (mini ? 1 : 3); l++) for (let x = 0; x < w; x++) {
        const y = (mini ? G - 5 : st.hz + 3 + l * 7) + Math.sin(x * 0.05 + t * (0.25 + l * 0.12) + l * 2) * 2.5, thick = 3 + 2 * Math.sin(x * 0.034 - t * 0.2 + l);
        for (let k = 0; k < thick; k++) if (bayer(x + R(t * 2), R(y) + k) < 0.3) px(c, x, y + k, 1, 1, '#9fb0a4');
      }
      c.globalAlpha = 1;
      // Meowch's flashlight
      const on = p && !p.asleep, dir = p ? p.dir : 1, x0 = cx + dir * 9, reach = mini ? 46 : 52;
      if (on) for (let k = 0; k < reach; k++) {
        const half = 1 + k * 0.19;
        for (let i = -R(half); i <= half; i++) if (bayer(R(x0) + k * dir + 400, G - 4 + i) < 0.42 * (1 - k / reach) + 0.05) px(c, x0 + k * dir, G - 4 + i, 1, 1, '#ffedb0');
      }
      // zombie cats, shuffling about; the light turns them round
      const count = mini ? 2 : clamp(R(w / 45), 2, 4), base = G - (mini ? 1 : 4);
      if (!st.dead) st.dead = Array.from({ length: count }, (_, i) => ({ x: w * (0.12 + (i * 0.86) / count), dir: i % 2 ? -1 : 1 }));
      st.dead.forEach((z, i) => {
        const ahead = (z.x - x0) * dir, lit = on && ahead > -2 && ahead < reach * 0.85;
        if (lit) z.dir = dir; else if (z.x < 6) z.dir = 1; else if (z.x > w - 6) z.dir = -1;
        if (!reduceMotion) z.x = clamp(z.x + z.dir * (lit ? 0.32 : 0.1) * (Math.sin(t * 2.2 + i * 2) > -0.4 ? 1 : 0), 3, w - 3);
        const rows = Math.floor(t * (lit ? 5 : 1.8) + i) % 2 ? ZOMBIE.a : ZOMBIE.b;
        sprite(c, rows, z.x - 6, base - rows.length, lit
          ? { f: '#a9c49a', e: '#ffffff', m: '#3a2a2a', t: i % 2 ? '#a07a5a' : '#7486a8', p: '#5a5f70' }
          : { f: '#7d957c', e: '#ff5a4a', m: '#1a1414', t: i % 2 ? '#6b5442' : '#4f5f78', p: '#3a3f4a' }, z.dir < 0);
      });
      if (!mini) { // lamp on the table
        const x = st.safe + 7, glow = 0.85 + 0.15 * Math.sin(t * 2.3);
        for (let r = 13; r > 2; r -= 3) { c.globalAlpha = 0.08 * glow; disc(c, x, G - 16, r, '#ffc86a'); }
        c.globalAlpha = 1; px(c, x - 1, G - 17, 3, 4, '#ffe2a0'); px(c, x - 1, G - 18, 3, 1, '#b98a3c');
      }
    },
  };

  // ==== GHIBLI ====
  function puff(c, x, y, size) { // a big summer cloud: shaded base, bright top
    [[0, 0, 1], [-1, 0.35, 0.75], [1, 0.3, 0.8], [-1.8, 0.7, 0.45], [1.9, 0.65, 0.5], [0.4, -0.5, 0.7]].forEach(([a, b, r]) => disc(c, x + a * size, y + b * size, R(r * size), '#c9dfe0'));
    [[0, 0, 0.9], [-1, 0.3, 0.62], [1, 0.22, 0.68], [0.4, -0.55, 0.6]].forEach(([a, b, r]) => disc(c, x + a * size - 1, y + b * size - 1, R(r * size), '#fbfdf2'));
  }
  function bigTree(c, x, y, size) {
    px(c, x - 2, y - size, 5, size, '#5b4632'); px(c, x - 2, y - size, 1, size, '#7d6244');
    [[0, -1.7, 0.85], [-0.9, -1.25, 0.65], [0.95, -1.2, 0.7], [-0.4, -2.2, 0.55], [0.6, -2.1, 0.5]].forEach(([a, b, r]) => {
      disc(c, x + a * size, y + b * size, R(r * size), '#2f6b46');
      disc(c, x + a * size - 1, y + b * size - 2, R(r * size * 0.75), '#438756');
    });
    for (let i = 0; i < size * 5; i++) { const a = rnd(i) * TAU, d = Math.sqrt(rnd(i + 9)) * size; px(c, x + Math.cos(a) * d * 1.4, y - size * 1.7 + Math.sin(a) * d * 0.7, 2, 1, i % 2 ? '#62a566' : '#2a6040'); }
  }
  function spirit(c, x, base, t) { // large, round, and in no hurry
    const top = base - 33 + R(Math.sin(t * 1.3) * 0.7), fur = '#6f7b80', dark = '#566166';
    [-6, 5].forEach((o) => { px(c, x + o, top - 7, 1, 8, fur); px(c, x + o - 1, top - 5, 3, 5, fur); });
    for (let y = 0; top + y < base; y++) {
      const half = R(13 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 20) / 21, 2))));
      px(c, x - half, top + y, half * 2 + 1, 1, fur); px(c, x + half - 1, top + y, 2, 1, dark);
    }
    disc(c, x, top + 22, 8, '#e4dfc6');
    [[-5, 17], [-1, 16], [3, 17], [-3, 21], [1, 21]].forEach(([a, b]) => { px(c, x + a, top + b + 1, 1, 1, '#8a9194'); px(c, x + a + 1, top + b, 1, 1, '#8a9194'); px(c, x + a + 2, top + b + 1, 1, 1, '#8a9194'); });
    px(c, x - 13, top + 17, 3, 9, dark); px(c, x + 11, top + 17, 3, 9, dark); // arms
    px(c, x - 8, base - 1, 6, 1, '#454e52'); px(c, x + 3, base - 1, 6, 1, '#454e52');
    const blink = t % 5.3 < 0.18;
    [-6, 4].forEach((o) => { px(c, x + o, top + 5, 3, blink ? 1 : 3, blink ? dark : '#ffffff'); if (!blink) px(c, x + o + 1, top + 6, 1, 1, '#14181a'); });
    px(c, x - 1, top + 6, 3, 1, '#23292b');
    c.globalAlpha = 0.7; [[-1, 1], [1, 1]].forEach(([d]) => { px(c, d < 0 ? x - 14 : x + 10, top + 9, 5, 1, '#2f3638'); px(c, d < 0 ? x - 14 : x + 10, top + 11, 5, 1, '#2f3638'); }); c.globalAlpha = 1;
    if (t % 13 > 9.5) { px(c, x - 6, top + 10, 13, 3, '#ffffff'); for (let i = -4; i < 6; i += 2) px(c, x + i, top + 10, 1, 3, '#b9c0c2'); } // the grin
    px(c, x - 5, top - 2, 11, 2, '#5cae58'); px(c, x - 3, top - 3, 8, 1, '#7cc870'); px(c, x + 5, top - 4, 2, 2, '#3f8a48'); // leaf hat
  }
  function catbus(c, x, y, t) { // facing right
    const o = '#d98a3e', d = '#a85f28', l = '#f0b468';
    for (let i = 0; i < 6; i++) { const k = Math.sin(t * 12 + i * 1.9); px(c, x - 16 + i * 6 + k * 2, y - 4, 2, 3 + (k > 0 ? 1 : 0), d); }
    px(c, x - 19, y - 15, 36, 11, o); px(c, x - 17, y - 17, 31, 2, o); px(c, x - 17, y - 17, 31, 1, l);
    for (let i = 0; i < 5; i++) { px(c, x - 16 + i * 6, y - 13, 4, 4, '#fff0ac'); px(c, x - 18 + i * 6, y - 17, 1, 11, d); }
    line(c, x - 20, y - 12, x - 27, y - 18 + Math.sin(t * 5) * 2, o, 3);
    px(c, x + 13, y - 17, 12, 12, o); px(c, x + 14, y - 20, 3, 3, o); px(c, x + 21, y - 20, 3, 3, o);
    px(c, x + 15, y - 14, 3, 3, '#fffbd0'); px(c, x + 21, y - 14, 3, 3, '#fffbd0'); px(c, x + 16, y - 13, 1, 1, '#3a2410'); px(c, x + 22, y - 13, 1, 1, '#3a2410');
    px(c, x + 15, y - 9, 9, 2, '#fff8e6'); for (let i = 16; i < 24; i += 2) px(c, x + i, y - 9, 1, 2, '#c98a5a');
    for (let k = 0; k < 14; k++) for (let i = -R(1 + k * 0.3); i <= 1 + k * 0.3; i++) if (bayer(R(x) + 26 + k, R(y) - 12 + i) < 0.4 - k * 0.025) px(c, x + 26 + k, y - 12 + i, 1, 1, '#fff6b0');
  }
  const GHIBLI = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 14 : G - R(clamp(h * 0.13, 22, 34));
      sky(c, ['#4f94b4', '#7fbcc4', '#b5dcc8', '#e4ecc6'], 0, st.hz + 4);
      if (!mini) {
        puff(c, R(w * 0.7), R(h * 0.27), R(clamp(w * 0.1, 9, 18)));
        puff(c, R(w * 0.36), R(h * 0.47), R(clamp(w * 0.06, 6, 11)));
      }
      ridge(c, (x) => st.hz - (mini ? 2 : 7) - 4 * Math.sin(x * 0.035 + 1) - Math.sin(x * 0.21), '#86b7a0');
      ridge(c, (x) => st.hz - (mini ? 0 : 1) - 3 * Math.sin(x * 0.05 + 3.4), '#5e9b75');
      if (!mini) bigTree(c, R(clamp(w * 0.34, 32, 82)), st.hz + 4, R(clamp(h * 0.09, 15, 24)));
      ridge(c, (x) => st.hz + (mini ? 2 : 5) + Math.sin(x * 0.07), '#4a8a56');
      if (!mini) for (let r = 0; r < 4; r++) for (let x = (r % 2) * 4; x < w; x += 8) { px(c, x, st.hz + 9 + r * 4, 4, 1, '#6bab62'); px(c, x + 1, st.hz + 8 + r * 4, 1, 1, '#8cc873'); } // fields
      ridge(c, () => G - (mini ? 1 : 6), '#3b7547');
      px(c, 0, G - (mini ? 1 : 3), w, h, '#a98f66'); px(c, 0, G - (mini ? 1 : 3), w, 1, '#c9b084'); // dirt road
      for (let i = 0; i < w * 0.5; i++) px(c, rnd(i) * w, G - 1 + rnd(i + 40) * (h - G + 1), 2 + (i % 2), 1, i % 2 ? '#957c56' : '#bba278');
      for (let i = 0; i < w * 0.7; i++) { const x = rnd(i + 3) * w; px(c, x, G - (mini ? 2 : 7) - (i % 2), 1, 2 + (i % 2), i % 3 ? '#4f9155' : '#74b565'); if (i % 9 === 0) px(c, x, G - (mini ? 3 : 8), 1, 1, i % 2 ? '#ffffff' : '#ffd86a'); }
      if (mini) return;
      st.sp = w - 17;
      const x = st.stop = w - 38; // bus stop
      px(c, x, G - 29, 2, 30, '#8a8f8a'); px(c, x - 2, G, 6, 2, '#6f736e');
      disc(c, x + 1, G - 31, 5, '#c9473c'); disc(c, x + 1, G - 31, 3, '#f7f1de'); px(c, x - 1, G - 31, 5, 1, '#3a4a70');
      px(c, x - 3, G - 23, 8, 9, '#f2ead2'); for (let i = 0; i < 3; i++) px(c, x - 2, G - 21 + i * 2, 5, 1, '#9a968a');
    },
    spot: () => (mini ? null : st.stop - 15), // waiting for the bus
    move(c, t) {
      if (!mini) {
        for (let i = 0; i < 3; i++) { const x = ((rnd(i + 5) * w + t * (1 + i * 0.4)) % (w + 40)) - 20; c.globalAlpha = 0.7; px(c, x, h * (0.1 + i * 0.06), 16, 1, '#f2f8ec'); px(c, x + 4, h * (0.1 + i * 0.06) - 1, 8, 1, '#f2f8ec'); }
        c.globalAlpha = 1;
        const b = event(t, 26, 5, 19);
        if (b >= 0) catbus(c, b * (w + 90) - 45, G - 6 - Math.abs(Math.sin(t * 7)) * 2, t);
        spirit(c, st.sp, G - 2, t);
      }
      // soot sprites: out for a run with their sugar stars, shy of the cat
      const cx = catX(), there = P.catPos && P.catPos();
      if (!st.soot) st.soot = Array.from({ length: mini ? 4 : 6 }, (_, i) => ({ x: w * (0.25 + i * 0.09), d: i % 2 ? 1 : -1 }));
      st.soot.forEach((q, i) => {
        const near = there && Math.abs(q.x - cx) < 13, go = near || Math.sin(t * 0.7 + i * 1.7) > -0.2;
        if (near) q.d = q.x < cx ? -1 : 1;
        if (q.x < edgeW() + 3) q.d = 1; else if (q.x > w - 5) q.d = -1;
        if (go && !reduceMotion) q.x = clamp(q.x + q.d * (near ? 1.1 : 0.45), 3, w - 4);
        const y = G + (mini ? -1 : 1 + (i % 3)) - (go ? Math.abs(Math.sin(t * 9 + i)) * 2 : 0);
        px(c, q.x - 1, y - 3, 3, 3, '#17191a'); px(c, q.x - 2, y - 2, 5, 1, '#17191a'); px(c, q.x, y - 4, 1, 5, '#17191a');
        px(c, q.x - 1, y - 2, 1, 1, '#ffffff'); px(c, q.x + 1, y - 2, 1, 1, '#ffffff');
        if (i % 2) px(c, q.x, y - 6, 2, 2, ['#ff9ab0', '#ffe27a', '#9ad8ff'][i % 3]);
      });
      // sunshower
      const n = R((w * h) / (mini ? 110 : 260)), roof = G - 18;
      for (let i = 0; i < n; i++) {
        const y = (rnd(i) * h + t * 70) % h, x = (((rnd(i + 300) * w - y * 0.1) % w) + w) % w;
        if (there && Math.abs(x - cx) < 9 && y > roof) continue; // dry under the leaf
        c.globalAlpha = 0.5; px(c, x, y, 1, 3, '#f4fbff');
      }
      c.globalAlpha = 1;
    },
  };

  // ==== HARRY POTTER ====
  const OWL = [['..ww......ww..', '.wwww.ww.wwww.', '...wwwwwwww...', '.....wyyw.....', '......ww......'], ['..............', '......ww......', '..wwwwwwwwww..', '.wwwwwyywwwww.', 'ww....ww....ww']];
  const SILVER = [['.........l.l', 'l........lll', '.lllllllllll', '..lllllll...', '.l.l...l.l..'], ['.........l.l', '.l.......lll', 'l.llllllllll', '..lllllll...', '...ll.ll....']];
  function tower(c, x, y, ww, tall, k) {
    const wall = '#2b2f4e', roof = '#171a33', edge = '#474d78';
    px(c, x, y - tall, ww, tall, wall); px(c, x, y - tall, 1, tall, edge); px(c, x - 1, y - tall, ww + 2, 2, edge);
    const peak = R(ww * 1.7);
    for (let i = 0; i < peak; i++) { const half = ((ww / 2 + 1) * (peak - i)) / peak; px(c, x + ww / 2 - half, y - tall - i - 1, Math.max(1, R(half * 2)), 1, roof); }
    for (let j = 4, i = 0; j < tall - 3; j += 5, i++) for (let a = 2; a < ww - 1; a += 3) if (rnd(x + i * 7 + a + k) > 0.42) { px(c, x + a, y - tall + j, 1, 2, '#ffcf6a'); st.lit.push([x + a, y - tall + j]); }
  }
  const HARRYPOTTER = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 14 : G - R(clamp(h * 0.12, 20, 32));
      st.lit = [];
      sky(c, ['#070a1e', '#101a3e', '#1e2f60', '#39508a', '#5a6fa0'], 0, st.hz + 3);
      stars(c, mini ? 24 : R(w * h / 260), st.hz * 0.8, '#9fb0dc');
      if (!mini) {
        const r = R(clamp(w * 0.09, 8, 16)), mx = R(w * 0.8), my = R(h * 0.17);
        for (let k = 3; k > 0; k--) { c.globalAlpha = 0.07; disc(c, mx, my, r + k * 4, '#dfe8ff'); }
        c.globalAlpha = 1; disc(c, mx, my, r, '#eef0dc'); disc(c, mx + 3, my + 2, 3, '#d5d8c4'); disc(c, mx - 4, my - 3, 2, '#d5d8c4');
      }
      ridge(c, (x) => st.hz - (mini ? 2 : 9) - (mini ? 2 : 7) * Math.sin(x * 0.04 + 0.6) - 2 * Math.sin(x * 0.13), '#22305a');
      if (mini) {
        [[0.2, 5, 8], [0.235, 4, 11], [0.27, 6, 6]].forEach(([k, a, b], i) => tower(c, R(w * k), G - 1, a, b, i));
        px(c, 0, G - 1, w, h, '#3b4158'); px(c, 0, G - 1, w, 1, '#5b6282'); return;
      }
      // castle on its rock
      const cx = st.castle = R(clamp(w * 0.4, 42, 98)), by = st.hz - 4;
      for (let i = -34; i <= 32; i++) { const top = 7 * Math.pow(Math.cos((i / 35) * 1.5), 0.5) + rnd(i + 60) * 2; px(c, cx + i, by - R(top) + 5, 1, R(top) + 4, '#191d36'); }
      px(c, cx - 22, by - 16, 44, 15, '#2b2f4e'); px(c, cx - 22, by - 16, 44, 1, '#474d78');
      for (let i = -22; i < 22; i += 4) px(c, cx + i, by - 18, 2, 2, '#2b2f4e'); // battlements
      [[-27, 8, 30], [-15, 7, 41], [-5, 11, 52], [9, 6, 36], [18, 9, 28]].forEach(([a, b, d], i) => tower(c, cx + a, by, b, d, i));
      for (let i = -19; i < 20; i += 5) { px(c, cx + i, by - 9, 2, 5, '#ffcf6a'); px(c, cx + i, by - 10, 1, 1, '#ffcf6a'); st.lit.push([cx + i, by - 9]); } // great hall
      // lake
      for (let y = st.hz; y < G - 3; y++) { px(c, 0, y, w, 1, y < st.hz + 5 ? '#24376a' : '#1a2850'); }
      px(c, 0, st.hz, w, 1, '#5872a8');
      // viaduct on the right
      st.rail = st.hz - 13;
      const vx = cx + 33;
      px(c, vx, st.rail, w, 3, '#565a78'); px(c, vx, st.rail, w, 1, '#7d82a2');
      for (let x = vx; x < w; x += 12) { px(c, x, st.rail + 3, 3, 13, '#4a4e6c'); px(c, x, st.rail + 3, 1, 13, '#6a6f90'); px(c, x + 3, st.rail + 3, 2, 1, '#4a4e6c'); px(c, x + 10, st.rail + 3, 2, 1, '#4a4e6c'); }
      // courtyard
      px(c, 0, G - 4, w, h, '#3b4158'); px(c, 0, G - 4, w, 1, '#6a7192');
      for (let y = G - 1, r = 0; y < h; y += 4, r++) { px(c, 0, y, w, 1, '#2e3348'); for (let x = (r % 2) * 6; x < w; x += 12) px(c, x, y - 3, 1, 3, '#2e3348'); }
      // school trunk with an owl cage on it
      const x = st.trunk = w - 22;
      px(c, x, G - 9, 17, 10, '#7a3f2c'); px(c, x, G - 9, 17, 1, '#a8603f'); px(c, x + 2, G - 9, 2, 10, '#c79a4a'); px(c, x + 13, G - 9, 2, 10, '#c79a4a'); px(c, x + 7, G - 6, 3, 2, '#e8c56a'); px(c, x, G - 5, 17, 1, '#54291c');
      for (let i = 0; i < 9; i += 2) px(c, x + 4 + i, G - 19, 1, 9, '#c9a85a'); px(c, x + 4, G - 10, 9, 1, '#c9a85a'); px(c, x + 5, G - 20, 7, 1, '#c9a85a'); px(c, x + 8, G - 22, 1, 2, '#c9a85a');
    },
    move(c, t) {
      twinkle(c, t, mini ? 5 : 18, st.hz * 0.7);
      st.lit.forEach(([x, y], i) => { if (Math.sin(t * 0.35 + i * 2.7) > 0.86) px(c, x, y, 1, 2, '#6a5a50'); });
      // floating candles
      for (let i = 0; i < (mini ? 9 : clamp(R(w / 9), 10, 22)); i++) {
        const n = mini ? 9 : clamp(R(w / 9), 10, 22), x = ((i + 0.3 + rnd(i) * 0.5) / n) * w, y = (mini ? 5 + rnd(i + 8) * 3 : h * (0.27 + rnd(i + 8) * 0.24)) + Math.sin(t * 0.8 + i * 1.9) * (mini ? 0.7 : 2.4), tall = mini ? 2 : 4 + R(rnd(i + 3) * 2);
        c.globalAlpha = 0.14; disc(c, x, y - 2, mini ? 2 : 4, '#ffcf7a'); c.globalAlpha = 1;
        px(c, x, y, mini ? 1 : 2, tall, '#efe6cc'); px(c, x, y - 2, 1, 2, Math.sin(t * 4 + i * 2) > 0 ? '#ffb03a' : '#ffd36a'); px(c, x, y - 1, 1, 1, '#fff6c8');
      }
      if (!mini) {
        // windows shimmering on the lake
        for (let i = 0; i < 16; i++) { const y = st.hz + 2 + rnd(i) * (G - st.hz - 9); c.globalAlpha = 0.35 + 0.3 * Math.sin(t * 1.5 + i * 2); px(c, st.castle - 24 + rnd(i + 20) * 48 + Math.sin(t + i) * 1.5, y, 3, 1, '#ffcf6a'); }
        c.globalAlpha = 1;
        // the school train
        const q = event(t, 24, 9, 19), from = st.castle + 33;
        if (q >= 0) {
          const y = st.rail, x0 = w + 6 - q * (w - from + 66);
          const part = (x, yy, ww, hh, col) => { const a = Math.max(R(x), from), b = R(x) + ww; if (b > a) px(c, a, yy, b - a, hh, col); };
          part(x0, y - 5, 11, 4, '#b32f30'); part(x0 + 8, y - 8, 5, 7, '#8f2226'); part(x0 + 9, y - 7, 3, 2, '#ffdf8a'); part(x0 + 2, y - 8, 2, 3, '#22232e'); part(x0, y - 1, 13, 1, '#22232e');
          for (let k = 0; k < 3; k++) { const x = x0 + 14 + k * 13; part(x, y - 7, 12, 6, '#8f2226'); part(x, y - 7, 12, 1, '#c9a85a'); part(x, y - 1, 12, 1, '#22232e'); for (let i = 1; i < 11; i += 3) part(x + i, y - 5, 2, 2, '#ffdf8a'); }
          for (let i = 0; i < 9; i++) { const k = (t * 0.7 + i / 9) % 1, x = x0 + 3 + k * 20; if (x < from + 3) continue; c.globalAlpha = 0.6 * (1 - k); disc(c, x, y - 9 - k * 9, 1 + R(k * 2.5), '#dfe4f4'); }
          c.globalAlpha = 1;
        }
        // owl post: the letter flutters down and waits a moment
        const u = (t + 14) % 19;
        if (u < 9) {
          const ox = w + 8 - u * (w + 20) / 5, drop = u - 2.1;
          if (u < 5) sprite(c, OWL[Math.floor(t * 6) % 2], ox - 7, h * 0.56 + Math.sin(u * 2) * 3, { w: '#f4f1e6', y: '#e8b84a' });
          const lx = w + 8 - 2.1 * (w + 20) / 5, ly = drop < 0 ? h * 0.56 + 6 + Math.sin(u * 2) * 3 : Math.min(G - 1, h * 0.56 + 6 + drop * 15), sway = drop > 0 && ly < G - 1 ? Math.sin(drop * 3) * 4 : 0;
          c.globalAlpha = u > 8 ? 9 - u : 1;
          const ex = drop < 0 ? ox : lx + sway; px(c, ex - 3, ly, 7, 4, '#f3e7c6'); px(c, ex, ly + 1, 1, 2, '#b8302f'); px(c, ex - 3, ly, 7, 1, '#d9c79a');
          c.globalAlpha = 1;
        }
      }
      // light at the tip of the wand, and now and then a silver cat runs from it
      const p = P.catPos && P.catPos();
      if (!p || p.asleep) return;
      const dir = p.dir, wx = catX() + dir * 11, wy = G - 6;
      c.globalAlpha = 0.16 + 0.05 * Math.sin(t * 2); disc(c, wx, wy, 5, '#cfe6ff'); c.globalAlpha = 0.3; disc(c, wx, wy, 2, '#ffffff'); c.globalAlpha = 1;
      for (let i = 0; i < 6; i++) { const k = (t * 0.5 + i / 6) % 1; c.globalAlpha = 1 - k; px(c, wx + Math.sin(i * 2.6 + t) * (1 + k * 5), wy - k * 9, 1, 1, i % 2 ? '#ffe9a0' : '#cfe6ff'); }
      c.globalAlpha = 1;
      const z = event(t, 15, 3.2, 8.5);
      if (z < 0) { st.cast = null; return; }
      if (!st.cast) st.cast = [wx, dir]; // where it was cast, so turning round doesn't move it
      const [zx, zd] = st.cast, x = zx + zd * z * 70, y = wy - 3 - Math.sin(z * Math.PI) * (mini ? 4 : 16);
      for (let i = 1; i < 14; i++) { c.globalAlpha = (1 - i / 14) * (1 - z) * 0.7; px(c, x - zd * i * 2, y + 2 + Math.sin(i * 0.9 + t * 5) * 1.5, 2, 1, '#bfe2ff'); }
      c.globalAlpha = 0.25 * (1 - z); disc(c, x, y + 2, 7, '#bfe2ff'); c.globalAlpha = Math.min(1, (1 - z) * 1.8);
      sprite(c, SILVER[Math.floor(t * 9) % 2], x - 6, y, { l: '#eaf6ff' }, zd < 0);
      c.globalAlpha = 1;
    },
  };

  // ==== LORD OF THE RINGS ====
  const WIZARD = ['......g...', '.....gg...', '....ggg...', '...gggg...', '.gggggggg.', '...fefef..', '...wwwww..', '..ggwwwg..', '..gggwgg..', '.gggggggg.', '.gggggggg.', 'fgggggggg.', '.ff.f..f..'];
  const door = (c, x, y, r) => { // round, green, with a brass knob in the exact middle
    disc(c, x, y, r + 2, '#8a6a44'); disc(c, x, y, r + 1, '#5e452c'); disc(c, x, y, r, '#3f8a4a');
    for (let i = -r + 2; i < r; i += 3) { const half = R(Math.sqrt(r * r - i * i)); px(c, x + i, y - half, 1, half * 2, '#2f6c3a'); }
    px(c, x, y, r > 4 ? 2 : 1, r > 4 ? 2 : 1, '#ffd86a');
  };
  const LOTR = {
    ground: () => (mini ? 2 : 10),
    still(c) {
      st.hz = mini ? 14 : G - R(clamp(h * 0.14, 24, 36));
      sky(c, ['#16234a', '#2c4a78', '#5f7f96', '#c9ae86', '#f3c06a'], 0, st.hz + 2);
      stars(c, mini ? 10 : 60, st.hz * 0.45, '#a9b8d8');
      // far off: mountains, the fire mountain, and the tower
      ridge(c, (x) => st.hz - (mini ? 2 : 8) - (mini ? 2 : 6) * Math.abs(Math.sin(x * 0.07 + 0.4)) - 3 * Math.abs(Math.sin(x * 0.17)), '#77707c');
      st.tower = R(w * (mini ? 0.9 : 0.86));
      if (!mini) {
        const vx = R(w * 0.66), tall = 27;
        for (let i = 0; i < tall; i++) { const half = 3 + i * 0.75; px(c, vx - half, st.hz - tall + i, R(half * 2), 1, i < 2 ? '#c9502e' : '#584a58'); }
        line(c, vx, st.hz - tall + 1, vx - 3, st.hz - tall + 9, '#e0703a'); line(c, vx + 1, st.hz - tall + 1, vx + 4, st.hz - tall + 13, '#c9502e');
        st.fire = [vx, st.hz - tall];
      }
      const th = mini ? 8 : 40, tx = st.tower, half = mini ? 1 : 3;
      px(c, tx - half, st.hz - th, half * 2 + 1, th + 3, '#2f2834'); px(c, tx - half - 1, st.hz - th * 0.6, half * 2 + 3, th, '#2f2834');
      [-1, 1].forEach((d) => px(c, tx + d * (half + (mini ? 0 : 1)), st.hz - th - (mini ? 2 : 8), 1, mini ? 3 : 9, '#2f2834')); // horns either side of the eye
      ridge(c, (x) => st.hz + 1 - (mini ? 0 : 3) * Math.sin(x * 0.045 + 2), '#5f8a52');
      st.path = (x) => st.hz + (mini ? 1 : 5) - (mini ? 0.5 : 2.5) * Math.sin(x * 0.06);
      ridge(c, st.path, '#4b7a44');
      if (mini) {
        const dx = R(w * 0.24); for (let i = -20; i <= 20; i++) px(c, dx + i, G - 1 - R(13 * Math.cos((i / 20) * 1.5)), 1, 16, '#5a9a48');
        door(c, dx, G - 5, 3); px(c, dx - 10, G - 6, 3, 3, '#ffd86a'); px(c, dx + 8, G - 6, 3, 3, '#ffd86a');
        ridge(c, () => G - 1, '#447a3a'); return;
      }
      // the hill, and the home in it
      const x = st.home = R(clamp(w * 0.36, 40, 84)), by = G - 4;
      for (let i = -48; i <= 48; i++) { const top = R(35 * Math.pow(Math.cos((i / 48) * 1.52), 0.75)); px(c, x + i, by - top, 1, top + 2, '#5a9a48'); px(c, x + i, by - top, 1, 2, '#83c060'); }
      for (let i = 0; i < 90; i++) { const a = (rnd(i) - 0.5) * 80, top = 35 * Math.pow(Math.cos((a / 48) * 1.52), 0.75); px(c, x + a, by - rnd(i + 7) * (top - 3), 1, 2, i % 2 ? '#4a8640' : '#70ae52'); }
      // oak on top
      px(c, x + 12, by - 45, 3, 14, '#5b4632'); [[13, -51, 7], [7, -47, 5], [20, -47, 5]].forEach(([a, b, r]) => { disc(c, x + a, by + b, r, '#3a6e3a'); disc(c, x + a - 1, by + b - 1, r - 2, '#55904a'); });
      st.chimney = [x - 14, by - 36]; px(c, x - 16, by - 36, 5, 7, '#8a6a54'); px(c, x - 17, by - 37, 7, 1, '#a88468');
      door(c, x, by - 10, 8);
      px(c, x - 8, by, 17, 1, '#c9b08a'); px(c, x - 10, by + 1, 21, 1, '#a89070');
      [-20, 20].forEach((o) => { disc(c, x + o, by - 9, 5, '#8a6a44'); disc(c, x + o, by - 9, 4, '#ffd27a'); px(c, x + o, by - 13, 1, 9, '#8a6a44'); px(c, x + o - 4, by - 9, 9, 1, '#8a6a44'); });
      ridge(c, (q) => G - 3 + Math.sin(q * 0.08) * 0.7, '#447a3a');
      for (let y = by + 2; y < h; y++) { const k = y - by; px(c, x - 5 - k * 0.8 + Math.sin(k * 0.5) * 2, y, 10 + R(k * 1.6), 1, k % 3 ? '#b39a72' : '#a08862'); }
      for (let i = 0; i < w * 0.6; i++) { const q = rnd(i + 2) * w; if (Math.abs(q - x) < 15) continue; px(c, q, G - 3 + rnd(i + 60) * 12, 1, 2, i % 2 ? '#5f9a4c' : '#36672f'); }
      for (let i = 0; i < 22; i++) { const o = (i % 2 ? 1 : -1) * (12 + rnd(i) * 18); px(c, x + o, by - 1 - R(rnd(i + 4) * 2), 1, 1, ['#ff8a9a', '#ffe27a', '#ffffff', '#c79aff'][i % 4]); px(c, x + o, by, 1, 2, '#3a7a3a'); }
      for (let q = x + 34; q < w; q += 6) { px(c, q, G - 9, 2, 8, '#8a6a44'); px(c, q, G - 9, 1, 8, '#ab8a5e'); } px(c, x + 32, G - 7, w, 1, '#8a6a44'); // fence
      px(c, w - 12, G - 14, 2, 14, '#6a4e34'); px(c, w - 18, G - 17, 14, 5, '#a88458'); px(c, w - 16, G - 15, 9, 1, '#5e452c'); // sign
    },
    spot: () => (mini ? null : st.home + 24),
    move(c, t) {
      // the Eye: always seems to know where Meowch is
      const tx = st.tower, ey = st.hz - (mini ? 10 : 45), look = clamp(R((catX() - tx) / (w * 0.35)), -2, 1);
      c.globalAlpha = 0.16 + 0.06 * Math.sin(t * 1.7); disc(c, tx, ey, mini ? 3 : 9, '#ff6a2a'); c.globalAlpha = 1;
      if (mini) { px(c, tx - 1, ey, 3, 1, '#ffb03a'); px(c, tx, ey, 1, 1, '#2a0a08'); }
      else { px(c, tx - 3, ey, 7, 1, '#ff7a2a'); px(c, tx - 2, ey - 1, 5, 3, '#ff9a3a'); px(c, tx - 1, ey - 2, 3, 5, '#ffc24a'); px(c, tx + (look < 0 ? -1 : look), ey - 2, 1, 5, '#2a0a08'); }
      if (!mini) {
        const [vx, vy] = st.fire; // smoke lit from below
        for (let i = 0; i < 9; i++) { const k = (t * 0.07 + i / 9) % 1; c.globalAlpha = 0.5 * (1 - k); disc(c, vx - k * 13 + Math.sin(i * 2 + t * 0.4) * 2, vy - 2 - k * 26, 2 + R(k * 4), k < 0.2 ? '#d9683a' : '#4a4250'); }
        c.globalAlpha = 1;
        // smoke rings from the chimney
        const [sx, sy] = st.chimney;
        for (let i = 0; i < 4; i++) { const k = (t * 0.11 + i / 4) % 1, r = 1 + k * 5; c.globalAlpha = 0.8 * (1 - k); for (let a = 0; a < 16; a++) px(c, sx + Math.cos(a / 16 * TAU) * r + k * 7, sy - 4 - k * 30 + Math.sin(a / 16 * TAU) * r * 0.45, 1, 1, '#eae6dc'); }
        c.globalAlpha = 1;
        // party fireworks
        for (let j = 0; j < 2; j++) {
          const f = event(t, 13, 3, 11 + j * 1.6), fx = w * (0.38 + j * 0.24), fy = h * (0.2 + j * 0.1), cols = [['#ffd86a', '#ff9a5a'], ['#9ae0a0', '#e8ffd0']][j];
          if (f < 0) continue;
          if (f < 0.3) { const k = f / 0.3; for (let i = 0; i < 6; i++) { c.globalAlpha = 1 - i / 6; px(c, fx, st.hz - 38 + (fy - st.hz + 38) * k + i * 2, 1, 2, '#ffe9a0'); } }
          else { const k = (f - 0.3) / 0.7, r = 20 * (1 - Math.pow(1 - k, 3)); c.globalAlpha = 1 - k; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, q = r * (i % 2 ? 1 : 0.6); px(c, fx + Math.cos(a) * q, fy + Math.sin(a) * q + k * k * 7, 1, 1 + (i % 2), cols[i % 2]); } }
          c.globalAlpha = 1;
        }
      }
      // nine walkers, on their way
      const pal = ['#5a4a3a', '#3f5a3a', '#6a5a44', '#4a4a5a', '#7a4a3a', '#8a8a92', '#3a4a3a', '#6a4a2a', '#4a3a3a'], tall = [3, 3, 3, 3, 5, 6, 5, 3, 5];
      const lead = ((t * 1.5 + w * 0.75) % (w + 50)) - 5;
      tall.forEach((k, i) => { const x = lead - i * 4, y = st.path(x) + 1, z = mini ? Math.min(k, 3) : k; if (x < 0 || (!mini && Math.abs(x - st.home) < 47 && y > G - 4 - 35 * Math.pow(Math.cos(((x - st.home) / 48) * 1.52), 0.75))) return; px(c, x, y - z - (Math.floor(t * 3 + i) % 2 && !mini ? 1 : 0), 2, z, pal[i]); px(c, x, y - z - 1, i === 5 ? 1 : 2, 1, i === 5 ? '#b9b9c2' : '#e0b890'); });
      // the wizard keeps Meowch company
      const step = follow(16, 0.6);
      if (st.pal != null) {
        const x = R(st.pal), walking = Math.abs(step) > 0.15, flip = walking ? step < 0 : st.pal > catX(), y = G - WIZARD.length - (walking && Math.floor(t * 6) % 2 ? 1 : 0);
        sprite(c, WIZARD, x - 5, y, { g: '#8e939e', f: '#e9e4da', e: '#2f5a8a', w: '#ffffff' }, flip);
        const sx = x + (flip ? -6 : 5);
        px(c, sx, y + 2, 1, WIZARD.length - 2, '#7a5a3a'); c.globalAlpha = 0.25 + 0.1 * Math.sin(t * 2); disc(c, sx, y + 1, 3, '#dff0ff'); c.globalAlpha = 1; px(c, sx, y, 1, 2, '#ffffff');
      }
      for (let i = 0; i < (mini ? 5 : 12); i++) { // fireflies
        const a = Math.sin(t * 0.9 + i * 2.1); if (a < 0) continue;
        c.globalAlpha = a; px(c, rnd(i) * w + Math.sin(t * 0.5 + i) * 6, G - 4 - rnd(i + 6) * (mini ? 9 : 26) + Math.cos(t * 0.7 + i) * 3, 1, 1, '#fff2a0');
      }
      c.globalAlpha = 1;
    },
  };

  // ==== PIRATES ====
  const PARROT = [['...rr.', '..rrwk', 'bb.rr.', '.bgrr.', '..grr.', '.t....', 't.....'], ['...rr.', '..rrwk', '..rrr.', '.ggrr.', 'bbrr..', '.t....', 't.....']];
  const SKULL = ['w...w', 'wwwww', 'wkwkw', 'wwwww', '.w.w.'];
  const PIRATES = {
    ground: () => (mini ? 3 : 10),
    still(c) {
      st.hz = mini ? 9 : G - R(clamp(h * 0.17, 30, 46));
      sky(c, ['#2a86b8', '#58b0d0', '#9ad6da', '#dff0d0'], 0, h);
      // the deck and rigging go on a layer of their own: the sea rolls behind them
      st.deck = document.createElement('canvas'); st.deck.width = w; st.deck.height = h;
      const d = st.deck.getContext('2d');
      const railY = G - (mini ? 5 : 12);
      if (!mini) {
        const m = st.mast = R(clamp(w * 0.36, 38, 86)), top = 12, half = R(clamp(w * 0.21, 22, 42)), y0 = R(h * 0.24), y1 = R(h * 0.53);
        [-1, 1].forEach((k) => { for (let i = 0; i < 3; i++) line(d, m, y0 - 8, m + k * (17 + i * 6), railY, '#4a3626'); for (let y = y1 + 6; y < railY; y += 6) { const u = (y - y0 + 8) / (railY - y0 + 8); line(d, m + k * 17 * u, y, m + k * 29 * u, y, '#4a3626'); } }); // ratlines
        px(d, m - 2, top, 5, h, '#6e4a2c'); px(d, m - 2, top, 1, h, '#946a42'); px(d, m + 2, top, 1, h, '#4c321e');
        for (let y = y0; y < y1; y++) { // a full sail
          const u = (y - y0) / (y1 - y0), belly = Math.sin(u * Math.PI) * 4, ww = half - 3 + belly;
          px(d, m - ww, y, R(ww * 2), 1, Math.floor(u * 7) % 2 ? '#e6d8b8' : '#f4ead0'); px(d, m + ww - 5, y, 5, 1, '#cdbd98');
        }
        for (let i = -half + 6; i < half; i += 11) px(d, m + i, y0, 1, y1 - y0, '#d5c6a2');
        px(d, m + half - 18, y1 - 13, 7, 6, '#c9a87a'); // patch
        [y0 - 2, y1].forEach((y) => { px(d, m - half - 2, y, half * 2 + 5, 2, '#6e4a2c'); px(d, m - half - 2, y, half * 2 + 5, 1, '#946a42'); });
        // the ship's mark on the sail
        const q = R(clamp(h * 0.012, 2, 3)), sx = m - R(2.5 * q), sy = R((y0 + y1) / 2 - 3 * q);
        SKULL.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row[i] === 'w') px(d, sx + i * q, sy + j * q, q, q, '#3a3136'); });
        line(d, m - 4 * q, sy + 6 * q, m + 4 * q, sy + 8 * q, '#3a3136', q - 1); line(d, m + 4 * q, sy + 6 * q, m - 4 * q, sy + 8 * q, '#3a3136', q - 1);
        px(d, m - 6, top + 10, 13, 2, '#946a42'); px(d, m - 5, top + 5, 11, 5, '#6e4a2c'); // crow's nest
        // map, pinned to the mast
        px(d, m - 6, G - 21, 13, 9, '#efdcae'); px(d, m - 6, G - 21, 13, 1, '#d1b87e'); [[-4, -15], [-2, -16], [0, -17], [2, -16]].forEach(([a, b]) => px(d, m + a, G + b, 1, 1, '#8a6a44')); px(d, m + 3, G - 18, 1, 1, '#c9302e'); px(d, m + 5, G - 18, 1, 1, '#c9302e'); px(d, m + 4, G - 17, 1, 1, '#c9302e'); px(d, m + 3, G - 16, 1, 1, '#c9302e'); px(d, m + 5, G - 16, 1, 1, '#c9302e');
      }
      px(d, 0, railY, w, 2, '#9a6a3e'); px(d, 0, railY, w, 1, '#c08c56'); // rail
      for (let x = 3; x < w; x += mini ? 9 : 8) { px(d, x, railY + 2, 2, 7, '#7e5532'); px(d, x, railY + 2, 1, 7, '#a87648'); }
      const y0 = G - (mini ? 2 : 4);
      px(d, 0, y0, w, h, '#8a5e38'); px(d, 0, y0, w, 1, '#b5834e');
      for (let y = y0 + 3, r = 0; y < h; y += 4, r++) { px(d, 0, y, w, 1, '#6a4527'); for (let x = 8 + ((r * 17) % 30); x < w; x += 34) px(d, x, y - 3, 1, 3, '#6a4527'); }
      if (mini) return;
      // treasure
      const x = st.chest = w - 21;
      px(d, x, G - 8, 17, 9, '#6e3f24'); px(d, x, G - 8, 17, 1, '#d9a83a'); px(d, x, G - 4, 17, 1, '#4c2a18'); px(d, x + 7, G - 6, 3, 3, '#ffd35a'); px(d, x + 1, G - 8, 1, 9, '#d9a83a'); px(d, x + 15, G - 8, 1, 9, '#d9a83a');
      px(d, x, G - 17, 17, 6, '#4c2a18'); px(d, x, G - 18, 17, 2, '#8a5230'); px(d, x, G - 18, 1, 7, '#d9a83a'); px(d, x + 16, G - 18, 1, 7, '#d9a83a');
      for (let i = 0; i < 15; i++) { const hh = R(3 * Math.sin(((i + 1) / 16) * Math.PI) + rnd(i)); px(d, x + 1 + i, G - 8 - hh, 1, hh, i % 3 ? '#ffd35a' : '#e8a52e'); }
      px(d, x + 4, G - 12, 2, 2, '#e0483f'); px(d, x + 11, G - 11, 2, 2, '#4fc3d9');
      st.wheel = [R((st.mast + st.chest) / 2) + 6, G - 12];
      px(d, st.wheel[0] - 1, G - 12, 3, 12, '#5c3c22'); px(d, st.wheel[0] - 3, G - 1, 7, 2, '#5c3c22');
    },
    move(c, t) {
      const roll = Math.sin(t * 0.65) * (mini ? 0.01 : 0.035), heave = Math.sin(t * 0.9 + 1) * (mini ? 0.7 : 2);
      const sea = (x) => R(st.hz + heave + (x - w / 2) * roll);
      if (!mini) {
        const sx = w * 0.84, sy = h * 0.14;
        for (let k = 3; k > 0; k--) { c.globalAlpha = 0.14; disc(c, sx, sy, 7 + k * 4, '#fff6c8'); } c.globalAlpha = 1; disc(c, sx, sy, 7, '#fff8d8');
        for (let i = 0; i < 4; i++) { const x = ((rnd(i + 31) * (w + 50) + t * (1.2 + i * 0.4)) % (w + 50)) - 25, y = h * (0.1 + rnd(i + 5) * 0.4); disc(c, x, y, 4, '#f4fbf4'); disc(c, x + 6, y + 1, 3, '#f4fbf4'); disc(c, x - 6, y + 1, 3, '#f4fbf4'); px(c, x - 9, y + 3, 19, 2, '#d2ebea'); }
        for (let i = 0; i < 3; i++) { const a = t * 0.4 + i * 2, x = w * 0.75 + Math.cos(a) * 16, y = h * 0.36 + Math.sin(a * 1.3) * 9, f = Math.sin(t * 5 + i) > 0 ? 1 : 0; px(c, x - 3, y - f, 3, 1, '#ffffff'); px(c, x + 1, y - f, 3, 1, '#ffffff'); px(c, x, y, 1, 1, '#6a7a84'); }
        // skull island
        const ix = R(w * 0.78), y = sea(ix) + 1;
        for (let i = -22; i <= 22; i++) { const top = R(3 + 3 * Math.cos((i / 22) * 1.5)); px(c, ix + i, y - top, 1, top + 3, '#e9d6a0'); }
        disc(c, ix, y - 13, 9, '#7f8a80'); disc(c, ix - 1, y - 14, 7, '#9aa598'); px(c, ix - 5, y - 6, 11, 5, '#8c978b');
        [[-9, -23], [5, -23]].forEach(([a, b]) => { px(c, ix + a + 1, y + b, 3, 6, '#7f8a80'); }); // it has ears
        px(c, ix - 5, y - 15, 3, 4, '#23302f'); px(c, ix + 2, y - 15, 3, 4, '#23302f'); px(c, ix - 1, y - 9, 2, 1, '#23302f'); for (let i = -4; i < 5; i += 2) px(c, ix + i, y - 5, 1, 4, '#3c4a48');
        [[-17, 14], [15, 11]].forEach(([a, tall]) => { line(c, ix + a, y - 4, ix + a + 2, y - 4 - tall, '#8a6238', 1); for (let k = 0; k < 6; k++) { const an = Math.PI + (k / 5) * Math.PI; line(c, ix + a + 2, y - 4 - tall, ix + a + 2 + Math.cos(an) * 6, y - 3 - tall + Math.sin(an) * 3 + Math.sin(t + k) * 0.6 + 2, k % 2 ? '#3f9a50' : '#2f7f42'); } });
      }
      { // another ship, keeping its distance
        const x = ((t * 1.1 + w * 0.42) % (w + 40)) - 20, y = sea(x) + 1, k = mini ? 0 : 3;
        px(c, x - 7, y - 3, 15, 3, '#4a3426'); px(c, x - 9, y - 4, 4, 2, '#4a3426'); px(c, x + 7, y - 4, 4, 1, '#4a3426');
        [-4, 2].forEach((o) => { px(c, x + o + 1, y - 9 - k, 1, 7 + k, '#4a3426'); px(c, x + o - 1, y - 8 - k, 5, 4 + k, '#33303a'); });
        px(c, x + 3, y - 11 - k, 3, 1, '#c9302e');
      }
      // the sea, tilting because the ship does
      for (let x = 0; x < w; x++) {
        const y = sea(x);
        px(c, x, y, 1, h - y, '#3fb0b4'); px(c, x, y, 1, 1, '#c9f0e4');
        if (mini) { px(c, x, y + 3, 1, h, '#2388a0'); continue; }
        px(c, x, y + 8 + R(Math.sin(x * 0.12 + t * 0.9) * 1.5), 1, h, '#2795a6'); px(c, x, y + 19 + R(Math.sin(x * 0.09 - t * 1.1) * 2.2), 1, h, '#1b7792');
      }
      for (let i = 0; i < w * 0.3; i++) { const x = (rnd(i) * w + t * (1 + rnd(i + 3) * 2)) % w; c.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.7 + i * 2); px(c, x, sea(x) + 2 + rnd(i + 11) * (mini ? 5 : 32), 2 + (i % 3), 1, '#bdeee2'); }
      c.globalAlpha = 1;
      // something with tentacles, just curious
      const z = event(t, 20, 7, 14.5);
      if (z >= 0) {
        const up = Math.sin(z * Math.PI), base = G - (mini ? 3 : 8), len = mini ? 13 : 38;
        [[mini ? 0.55 : 0.56, 1, 0], [mini ? 0.63 : 0.7, 0.62, 2]].forEach(([k, size, ph]) => {
          const n = R(len * size);
          for (let i = 0; i < n; i++) {
            const y = base - i + (1 - up) * (n + 4), v = i / n, x = w * k + Math.sin(i * (mini ? 0.35 : 0.15) + t * 1.8 + ph) * v * (mini ? 2.5 : 8), half = R((mini ? 1.4 : 3.6) * (1 - v * 0.85));
            px(c, x - half, y, half * 2 + 1, 1, '#a8477a'); px(c, x - half, y, 1, 1, '#d0709a'); if (i % 3 === 0 && half > 0) px(c, x + half - 1, y, 1, 1, '#ffc6d4');
          }
        });
      }
      c.drawImage(st.deck, 0, 0);
      const cx = catX(), there = P.catPos && P.catPos();
      if (!mini) {
        // flag
        const fx = st.mast + 3;
        for (let i = 0; i < 19; i++) px(c, fx + i, 13 + R(Math.sin(i * 0.5 - t * 4) * i * 0.09), 1, 11, '#1b1a22');
        sprite(c, SKULL, fx + 6, 16 + R(Math.sin(4 - t * 4) * 0.7), { w: '#ffffff' });
        // wheel, answering the roll
        const [wx, wy] = st.wheel, a0 = Math.sin(t * 0.65 + 0.6) * 0.9;
        for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; px(c, wx + Math.cos(a) * 6, wy + Math.sin(a) * 6, 2, 2, '#a5713f'); }
        for (let i = 0; i < 8; i++) { const a = a0 + (i / 8) * TAU; line(c, wx, wy, wx + Math.cos(a) * 9, wy + Math.sin(a) * 9, i ? '#7a4e2a' : '#d9a83a'); }
        disc(c, wx, wy, 1, '#d9a83a');
        for (let i = 0; i < 3; i++) if (Math.sin(t * 2 + i * 2.2) > 0.8) { const x = st.chest + 3 + i * 5, y = G - 11 + (i % 2); px(c, x - 1, y, 3, 1, '#fffbe0'); px(c, x, y - 1, 1, 3, '#fffbe0'); }
      }
      // parrot: flaps after Meowch, settles on the rail
      const step = follow(14, 0.8);
      if (st.pal != null && there) {
        const flying = Math.abs(step) > 0.12;
        st.up = clamp((st.up || 0) + (flying ? 0.12 : -0.1), 0, 1);
        const flip = flying ? step < 0 : st.pal > cx, perch = G - (mini ? 5 : 12), y = perch - 5 - st.up * (mini ? 2 : 9) + (flying ? Math.sin(t * 6) * 1.3 : 0);
        sprite(c, PARROT[flying && Math.floor(t * 10) % 2 ? 0 : 1], st.pal - 3, y, { r: '#e23b36', w: '#ffffff', k: '#2a2a2a', g: '#f4c33a', b: '#2f7fe0', t: '#2f7fe0' }, flip);
      }
    },
  };

  const SCENES = { dune: DUNE, christmas: CHRISTMAS, summer: SUMMER, rain: RAIN, odyssey: ODYSSEY, starwars: STARWARS, dc: DC, cyberpunk: CYBERPUNK, space: SPACE, breakingbad: BREAKINGBAD, xmen: XMEN, residentevil: RESIDENTEVIL, ghibli: GHIBLI, harrypotter: HARRYPOTTER, lotr: LOTR, pirates: PIRATES };

  // ==== COSTUMES ====
  // Where the head is in each cat pose: x/y of the left ear tip, then the face's left edge and eye row.
  const HEAD = {
    walk1: [11, 1, 11, 4], walk2: [11, 1, 11, 4], sit: [11, 0, 11, 3], happy: [11, 0, 11, 3], eat: [11, 2, 9, 5],
    hi5: [9, 0, 9, 3], wave2: [9, 0, 9, 3], lounge: [11, 5, 11, 8], sleep: [11, 6, 11, 8], stretch: [11, 6, 11, 9],
  };
  const WALKING = { walk1: 1, walk2: 1 };
  // Colors the body below the chin, leaving the face, tail and a raised paw as fur.
  function suit(c, ey, pose, rows, color) {
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) {
      if (pose === 'stretch') { if (row[x] === '#' && y > 4 && x < 11) px(c, x, y, 1, 1, color(x, y)); continue; }
      if (row[x] !== '#' || y < ey + 2 || (pose === 'sleep' ? x > 10 : !WALKING[pose] && x < 7) || (x === 15 && y < 7)) continue;
      px(c, x, y, 1, 1, color(x, y));
    } });
  }
  const WEAR = {
    dune(c, [, , fx, ey], pose, rows, blink) {
      suit(c, ey, pose, rows, (x, y) => ((x + y) % 4 === 0 ? '#cbb498' : '#8c7664'));
      if (pose !== 'happy' && pose !== 'sleep' && !blink) { px(c, fx + 1, ey, 1, 1, '#2f8cff'); px(c, fx + 3, ey, 1, 1, '#2f8cff'); }
      // nose tube: from the nose, across the cheek, looping down into the chest of the suit
      px(c, fx + 2, ey + 1, 4, 1, '#17110f');
      if (pose === 'sleep' || pose === 'stretch') return;
      px(c, fx + 5, ey + 2, 1, 1, '#17110f');
      px(c, fx + 3, ey + 3, 2, 1, '#17110f');
      px(c, fx + 2, ey + 4, 1, 1, '#17110f');
    },
    christmas(c, [hx, hy, , ey], pose) {
      const hat = ['...rr...', '..rrrrww', '.rrrr.ww', '.rrrr...', 'wwwwwww.'];
      sprite(c, hat, hx - 1, hy - 3, { r: '#e03a3a', w: '#ffffff' });
      if (pose === 'sleep' || pose === 'eat' || pose === 'lounge' || pose === 'stretch') return;
      px(c, hx - 1, ey + 2, 6, 1, '#2f9a5a'); px(c, hx, ey + 3, 1, 2, '#2f9a5a'); px(c, hx, ey + 4, 1, 1, '#ffffff'); // scarf
    },
    summer(c, [, , fx, ey]) {
      px(c, fx - 1, ey, 7, 1, '#14141c');
      px(c, fx, ey + (ey < 8 ? 1 : 0), 2, 1, '#14141c'); px(c, fx + 3, ey + (ey < 8 ? 1 : 0), 2, 1, '#14141c');
      px(c, fx + 1, ey, 1, 1, '#7fe0ff'); px(c, fx + 4, ey, 1, 1, '#7fe0ff');
    },
    rain(c, head, pose) {
      const top = mini ? -7 : -10;
      const halves = [2, 6, 8, 10, 11];
      px(c, 8, top - 1, 1, 1, '#f2e3c0');
      px(c, 8, top + 5, 1, (pose === 'sleep' ? 9 : 7) - top - 5, '#e8d7b0');
      halves.forEach((half, i) => { for (let x = -half; x <= half; x++) {
        const panel = Math.floor(((x / half + 1) / 2) * 4.99);
        px(c, 8 + x, top + i, 1, 1, panel % 2 ? '#ffd15a' : i > 3 ? '#c93a3f' : '#e8494e');
      } });
      for (let x = -11; x <= 11; x++) if (Math.abs(x) % 5 === 1 || Math.abs(x) === 11) px(c, 8 + x, top + 5, 1, 1, '#c93a3f');
    },
    odyssey(c, [hx, hy], pose) {
      const y = hy + 1;
      px(c, hx, y + 1, 5, 1, '#2f8a4a'); // laurel band with leaves, and a berry
      [-1, 1, 3, 5].forEach((i) => px(c, hx + i, y, 1, 1, '#58c46a'));
      px(c, hx - 1, y + 1, 1, 1, '#58c46a'); px(c, hx + 5, y + 1, 1, 1, '#58c46a');
      px(c, hx + 2, y, 1, 1, '#e0574f');
      if (pose === 'walk1' || pose === 'walk2') { px(c, 3, 6, 8, 1, '#c43c3c'); px(c, 2, 7, 7, 2, '#a82f35'); px(c, 2, 9, 4, 1, '#a82f35'); px(c, 11, 6, 1, 1, '#ffe2a0'); } // cape
      else if (pose === 'stretch') { px(c, 1, 6, 6, 1, '#c43c3c'); px(c, 1, 7, 6, 2, '#a82f35'); }
      else if (pose !== 'sleep' && pose !== 'eat') { px(c, 8, 6, 2, 5, '#a82f35'); px(c, 9, 6, 4, 1, '#c43c3c'); px(c, 13, 6, 1, 1, '#ffe2a0'); }
    },
  };

  WEAR.starwars = (c, [, , fx, ey], pose, rows) => {
    const chest = WALKING[pose] ? 11 : fx;
    suit(c, ey, pose, rows, (x, y) => (y === ey + 2 ? '#8a6040' : !WALKING[pose] && y === 9 ? '#2e1d14' : x >= chest && x < chest + 3 && y < 9 ? '#e8d9b8' : (x + y * 2) % 7 === 0 ? '#54351f' : '#6b4629'));
    if (pose === 'sleep' || pose === 'eat' || pose === 'stretch') { px(c, 17, 11, 3, 1, '#c3cad6'); px(c, 18, 11, 1, 1, '#d8433b'); return; } // switched off, on the floor
    const up = pose === 'hi5' || pose === 'wave2';
    const x = up ? 15 : 17, y = pose === 'hi5' ? 1 : pose === 'wave2' ? 3 : 7; // y: bottom of the blade
    if (!up) px(c, 14, 8, 4, 1, '#8a6040'); // sleeve
    c.globalAlpha = 0.35; px(c, x - 1, y - 11, 3, 12, '#3f9dff'); c.globalAlpha = 1;
    px(c, x, y - 11, 1, 12, '#e6f6ff');
    px(c, x, y + 1, 1, up ? 1 : 3, '#c3cad6');
    if (!up) px(c, x, y + 2, 1, 1, '#3a4152');
  };
  WEAR.dc = (c, [, , fx, ey], pose, rows, blink) => {
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      if (WALKING[pose] ? x < 2 : pose === 'sleep' ? x < 2 : pose === 'stretch' ? y < 5 : x < 7) continue; // the tail stays fluffy
      const face = y === ey + 1 && x >= fx && x < fx + 5;
      const paw = x === 15 && (pose === 'hi5' || pose === 'wave2') && y < 5;
      if (face) continue;
      px(c, x, y, 1, 1, paw || y === 11 || (WALKING[pose] && y === 10) ? '#ffd23f' : (WALKING[pose] ? y === 9 : x === 8) ? '#a3141d' : '#dc2a30');
    } });
    if (pose !== 'happy' && pose !== 'sleep' && !blink) { px(c, fx + 1, ey, 1, 1, '#ffffff'); px(c, fx + 3, ey, 1, 1, '#ffffff'); }
    [[fx - 1, -1], [fx + 5, 1]].forEach(([x, d]) => { px(c, x, ey - 1, 1, 2, '#ffd23f'); px(c, x + d, ey - 2, 1, 2, '#ffd23f'); }); // little bolts on the cowl
    if (pose === 'sleep' || pose === 'stretch') return;
    const ex = WALKING[pose] ? 6 : pose === 'hi5' || pose === 'wave2' ? 10 : 11, y = WALKING[pose] ? 7 : 8; // bolt on a white badge
    px(c, ex - 1, y - 1, 3, 3, '#ffffff'); px(c, ex + 1, y - 1, 1, 1, '#f0a800'); px(c, ex, y, 1, 1, '#f0a800'); px(c, ex - 1, y + 1, 1, 1, '#f0a800');
  };

  WEAR.cyberpunk = (c, [hx, hy, fx, ey], pose, rows) => {
    suit(c, ey, pose, rows, (x, y) => {
      if (WALKING[pose] ? y > 9 && x > 9 : y === 11 && x > 11) return '#c4d0e4'; // chrome leg
      if (y === (pose === 'stretch' ? 5 : ey + 2)) return '#ff3d9a'; // collar
      if (y === 9 && pose !== 'sleep') return '#2de2e6';
      return (x * 3 + y) % 8 === 0 ? '#7a66c4' : '#4f3f92';
    });
    const asleep = pose === 'sleep';
    px(c, hx + 1, hy, 3, 1, '#ff3d9a'); px(c, hx + 1, hy - 1, 3, 1, '#ff3d9a'); px(c, hx, hy - 2, 3, 1, '#ff7ac0'); px(c, hx - 1, hy - 3, 2, 1, '#ff7ac0'); // mohawk, swept back
    c.globalAlpha = asleep ? 0.12 : 0.3; px(c, fx - 1, ey - 1, 8, 3, '#2de2e6'); c.globalAlpha = 1; // visor glow
    px(c, fx, ey, 6, 1, asleep ? '#1b6f7a' : '#2de2e6');
    px(c, fx - 1, ey, 1, 1, '#1a1030');
    if (!asleep) px(c, fx + 3, ey, 2, 1, '#e6ffff');
  };

  WEAR.space = (c, [hx, hy, , ey], pose, rows) => {
    suit(c, ey, pose, rows, (x, y) => ((WALKING[pose] ? y === 11 : y === 11 && x > 8) ? '#8f9ab0' : y === 9 && pose !== 'sleep' ? '#5a4fd0' : (x + y) % 5 === 0 ? '#c3ccdc' : '#eef2f8'));
    if (WALKING[pose]) { px(c, 4, 3, 5, 3, '#c3ccdc'); px(c, 4, 3, 5, 1, '#eef2f8'); px(c, 5, 5, 1, 1, '#ff5a4a'); } // life support
    else if (pose !== 'sleep' && pose !== 'stretch') { const x = pose === 'hi5' || pose === 'wave2' ? 5 : 6; px(c, x, 6, 2, 4, '#c3ccdc'); px(c, x, 6, 1, 4, '#8f9ab0'); }
    // glass bubble around the head
    const top = hy - 2, bottom = Math.min(11, ey + 1);
    c.globalAlpha = 0.2; px(c, hx - 1, top + 1, 7, bottom - top, '#a9d4ff');
    c.globalAlpha = 0.85;
    px(c, hx, top, 5, 1, '#dcefff'); px(c, hx - 1, top + 1, 1, 1, '#dcefff'); px(c, hx + 5, top + 1, 1, 1, '#dcefff');
    px(c, hx - 2, top + 2, 1, bottom - top - 2, '#a9c8ea'); px(c, hx + 6, top + 2, 1, bottom - top - 2, '#a9c8ea');
    c.globalAlpha = 1;
    px(c, hx + 4, top + 1, 1, 1, '#ffffff'); px(c, hx + 5, top + 2, 1, 2, '#ffffff');
    px(c, hx - 1, bottom, 1, 1, '#8f9ab0'); px(c, hx + 5, bottom, 1, 1, '#8f9ab0');
  };
  WEAR.breakingbad = (c, [hx, hy, fx, ey], pose, rows) => {
    suit(c, ey, pose, rows, (x, y) => (y === ey + 2 ? '#d9a81e' : (WALKING[pose] ? y > 9 : y === 11 && x > 8) ? '#3a3a34' : !WALKING[pose] && x === fx + 1 && pose !== 'sleep' && pose !== 'stretch' ? '#b8860f' : (x * 2 + y) % 7 === 0 ? '#e0b022' : '#f7d23a'));
    // black hat with the ears poking out either side of the crown
    px(c, hx - 1, hy + 1, 7, 1, '#1a1714'); px(c, hx + 1, hy - 1, 3, 2, '#26221e'); px(c, hx + 1, hy, 3, 1, '#5c4a3a');
    // glasses and goatee
    px(c, fx, ey, 5, 1, '#1a1714');
    if (pose !== 'sleep' && pose !== 'happy') { px(c, fx + 1, ey, 1, 1, '#e6f6ff'); px(c, fx + 3, ey, 1, 1, '#e6f6ff'); }
    px(c, fx + 1, ey + 1, 3, 1, '#6b4426');
    if (ey + 2 < 12) px(c, fx + 2, ey + 2, 1, 1, '#6b4426');
  };

  WEAR.xmen = (c, [hx, hy, fx, ey], pose, rows, blink) => {
    const blue = '#2f56c8', yellow = '#ffd23a';
    suit(c, ey, pose, rows, (x, y) => {
      if (WALKING[pose] ? y > 9 : y === 11 && x > 8) return blue; // boots
      if (y === ey + 2) return blue; // shoulders
      if (WALKING[pose] ? y === 9 : y === 9 && pose !== 'sleep') return '#c22f36'; // belt
      return (WALKING[pose] ? x % 5 === 0 : x === 8) ? '#26262e' : yellow; // stripes down the side
    });
    // cowl: yellow, with the tall black fins
    px(c, fx, ey - 1, 5, 1, yellow); px(c, hx + 1, hy + 1, 3, 1, yellow);
    px(c, fx, ey, 5, 1, '#17171d');
    if (pose !== 'sleep' && pose !== 'happy' && !blink) { px(c, fx + 1, ey, 1, 1, '#ffffff'); px(c, fx + 3, ey, 1, 1, '#ffffff'); }
    [[hx, -1], [hx + 4, 1]].forEach(([x, d]) => { px(c, x, hy - 1, 1, 3, '#17171d'); px(c, x + d, hy - 3, 1, 4, '#17171d'); });
    if (pose === 'sleep') return;
    if (pose === 'hi5' || pose === 'wave2') { const y = pose === 'hi5' ? 1 : 3; [14, 16].forEach((x) => px(c, x, y - 3, 1, 4, '#e4ecf6')); px(c, 15, y - 4, 1, 5, '#ffffff'); px(c, 15, y + 1, 1, 2, blue); return; }
    const x = WALKING[pose] ? 13 : 14; // claws out in front
    px(c, x, 9, 4, 1, '#ffffff'); px(c, x, 11, 4, 1, '#e4ecf6');
  };
  WEAR.residentevil = (c, [hx, hy, fx, ey], pose, rows) => {
    suit(c, ey, pose, rows, (x, y) => {
      const front = WALKING[pose] ? x > 4 && x < 12 : x > 8;
      if (y === ey + 2) return front ? '#6f88b8' : '#40588a';
      if (WALKING[pose] ? y > 9 : y === 11 && x > 8) return '#23262c';
      return front && y < 9 ? '#28344c' : y === 9 ? '#8a6a3c' : '#40588a'; // vest, belt, uniform
    });
    // floppy fringe
    px(c, hx + 1, hy, 3, 1, '#b07a3e'); px(c, hx, hy + 1, 5, 1, '#b07a3e'); px(c, hx + 2, hy + 1, 2, 1, '#d09a58');
    if (ey - hy === 3) { px(c, fx + 3, ey - 1, 2, 1, '#b07a3e'); px(c, fx + 4, ey, 1, 1, '#b07a3e'); }
    if (pose === 'sleep' || pose === 'stretch') return;
    px(c, 14, 7, 3, 2, '#3a3f48'); px(c, 17, 7, 1, 2, '#fff3c4'); // flashlight
  };

  WEAR.ghibli = (c, head, pose) => {
    const top = mini ? -5 : -7; // a leaf makes a fine umbrella
    px(c, 8, top + 3, 1, (pose === 'sleep' ? 9 : 7) - top - 3, '#4c8a3e');
    [2, 5, 8, 9].forEach((half, i) => { for (let x = -half; x <= half; x++) px(c, 8 + x, top + i, 1, 1, x === 0 || Math.abs(x) === i * 2 + 1 ? '#b4e07c' : i < 2 ? '#74c25c' : '#58a84c'); });
    [-9, -8, -4, 0, 5, 9].forEach((x) => px(c, 8 + x, top + 4, 1, 1, '#438a40'));
    px(c, 7, top - 1, 2, 1, '#8ed46c');
  };
  WEAR.harrypotter = (c, [hx, hy, fx, ey], pose, rows, blink) => {
    suit(c, ey, pose, rows, (x, y) => {
      if (y === ey + 2 && pose !== 'stretch') return x % 3 ? '#a82c34' : '#f0bc3e'; // scarf
      return (WALKING[pose] ? y === 9 : x === 8 && y > 6) ? '#8a2630' : '#23232f'; // robe with a red lining
    });
    if (WALKING[pose]) { px(c, 9, 7, 1, 2, '#a82c34'); px(c, 9, 9, 1, 1, '#f0bc3e'); }
    // round glasses, and the scar
    [fx, fx + 2, fx + 4].forEach((x) => px(c, x, ey, 1, 1, '#17171f'));
    if (!blink && pose !== 'sleep' && pose !== 'happy') { px(c, fx + 1, ey, 1, 1, '#7fe0a0'); px(c, fx + 3, ey, 1, 1, '#7fe0a0'); }
    px(c, hx + 2, hy + 1, 1, 1, '#d8433b');
    if (pose === 'sleep' || pose === 'stretch') return;
    line(c, 14, 8, 17, 6, '#8a5a34'); px(c, 18, 5, 1, 1, '#ffffff'); // wand
  };
  WEAR.lotr = (c, [hx, hy, fx, ey], pose, rows) => {
    suit(c, ey, pose, rows, (x, y) => {
      const front = WALKING[pose] ? x > 9 : x > 9 && x < 13;
      if (y === ey + 2) return '#3f7f86';
      return front && y < 10 ? (y === ey + 3 ? '#e8dcc0' : '#d0a04a') : (x + y) % 5 === 0 ? '#9a5348' : '#7d3f3a'; // jacket over a waistcoat
    });
    // curls
    [[0, 1], [1, 0], [2, 1], [3, 0], [4, 1]].forEach(([a, b]) => px(c, hx + a, hy + b, 1, 1, a % 2 ? '#8a5630' : '#6e4224'));
    px(c, hx, hy + 1, 5, 1, '#6e4224'); px(c, hx + 1, hy + 1, 1, 1, '#9a653a'); px(c, hx - 1, hy + 2, 1, 2, '#6e4224');
    if (pose === 'sleep' || pose === 'stretch') return;
    px(c, fx + 2, ey + 3, 1, 1, '#fff0a0'); px(c, fx + 1, ey + 3, 1, 1, '#ffc83a'); if (ey < 8) px(c, fx + 2, ey + 4, 1, 1, '#ffc83a'); // the ring, on its chain
    px(c, fx + 1, ey + 2, 1, 1, '#d5dbe0');
  };
  WEAR.pirates = (c, [hx, hy, fx, ey], pose, rows) => {
    suit(c, ey, pose, rows, (x, y) => {
      if (WALKING[pose] ? y > 9 : y === 11 && x > 8) return '#2a2024'; // boots
      if (y === ey + 2) return '#f4ecd8'; // collar
      if (WALKING[pose] ? y === 9 : y === 9 && pose !== 'sleep') return '#e0a83a'; // sash
      return !WALKING[pose] && x === fx + 1 && pose !== 'sleep' && pose !== 'stretch' ? '#ffd35a' : (x + y * 2) % 7 === 0 ? '#8f2430' : '#b22f3a';
    });
    // tricorn with gold trim
    px(c, hx - 2, hy + 1, 9, 1, '#e0b03a'); px(c, hx - 2, hy, 9, 1, '#231f28'); px(c, hx - 2, hy - 1, 2, 1, '#231f28'); px(c, hx + 5, hy - 1, 2, 1, '#231f28');
    px(c, hx, hy - 2, 5, 2, '#2f2a36'); px(c, hx + 1, hy - 3, 3, 1, '#2f2a36'); px(c, hx + 2, hy - 1, 1, 1, '#ffffff');
    px(c, hx + 6, hy - 3, 1, 3, '#e2483f'); px(c, hx + 7, hy - 4, 1, 2, '#ff7a6a'); // feather
    px(c, fx + 3, ey, 2, 1, '#17131a'); if (ey - hy === 3) px(c, fx, ey - 1, 5, 1, '#17131a'); // eye patch
    if (pose === 'sleep' || pose === 'stretch' || pose === 'eat') return;
    const up = pose === 'hi5' || pose === 'wave2', y = pose === 'hi5' ? 1 : pose === 'wave2' ? 3 : 8; // cutlass
    if (up) { px(c, 15, y - 6, 1, 7, '#e8eef4'); px(c, 16, y - 7, 1, 4, '#ffffff'); px(c, 14, y, 3, 1, '#ffd35a'); }
    else { px(c, 14, y - 1, 1, 3, '#ffd35a'); px(c, 15, y, 3, 1, '#ffffff'); px(c, 17, y - 1, 2, 1, '#e8eef4'); }
  };

  // ==== size, loop, and what pet.js may ask ====
  function resize() {
    const want = SCENES[root.dataset.theme] ? root.dataset.theme : null;
    mini = phone.matches;
    s = innerWidth < 600 ? 2 : innerWidth >= 1400 ? 4 : 3; // same as the cat
    left = mini ? 0 : Math.ceil(term.getBoundingClientRect().right);
    const wide = innerWidth - left;
    const tall = mini ? parseFloat(getComputedStyle(root).getPropertyValue('--floor-h')) || 44 : innerHeight - statusbar.offsetHeight;
    // Same limit as the cat's own gutter check in pet.js. Too narrow or too short: colors only.
    const fits = mini || (wide >= 48 * s + 20 && tall >= 100 * s);
    name = want && fits ? want : null;
    if (name) root.dataset.scene = name; else delete root.dataset.scene;
    canvas.style.display = name ? 'block' : 'none';
    if (!name) return;

    w = Math.ceil(wide / s);
    h = Math.ceil(tall / s);
    [canvas, still, fade].forEach((c) => { c.width = w; c.height = h; });
    canvas.style.width = w * s + 'px';
    canvas.style.height = h * s + 'px';
    canvas.style.left = left + 'px';
    canvas.style.bottom = statusbar.offsetHeight + 'px';
    canvas.style.clipPath = 'inset(' + (h * s - tall) + 'px ' + (w * s - wide) + 'px 0 0)';
    st = {};
    bob = 0;
    G = h - SCENES[name].ground();
    SCENES[name].still(still.getContext('2d'));
    const f = fade.getContext('2d'), edge = edgeW();
    f.fillStyle = '#000';
    for (let x = 0; x < edge; x++) for (let y = 0; y < h; y++) if (bayer(x, y) > x / edge) f.fillRect(x, y, 1, 1);
    frame(performance.now());
  }

  const edgeW = () => (mini ? 0 : Math.min(26, R(w * 0.24))); // width of the faded left edge

  function frame(now) {
    const t = reduceMotion ? 4 : now / 1000;
    const sc = SCENES[name];
    bob = sc.lift ? sc.lift(t) : 0;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(still, 0, 0);
    sc.move(g, t);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(fade, 0, 0);
  }

  let last = 0;
  let running = false;
  function loop(now) {
    if (!name) { running = false; return; }
    requestAnimationFrame(loop); // booked first, so an error in one scene can't freeze the ones after it
    if (now - last >= (reduceMotion ? 1000 : FRAME_MS) - 4) { last = now; frame(now); } // browsers pause this in hidden tabs
  }
  function refresh() {
    try { resize(); } finally { if (name && !running) { running = true; requestAnimationFrame(loop); } }
  }

  const toPage = (x) => left + (x - CAT_W / 2) * s; // scene x of the cat's middle -> its CSS left
  P.scene = {
    name: () => name,
    lift: () => (h - G + bob) * s,
    pace: () => (SCENES[name].pace ? SCENES[name].pace() : 1), // walking speed, 1 = normal
    bounce: () => (SCENES[name].bounce ? SCENES[name].bounce(performance.now() / 1000) : 0), // extra height while walking
    headroom: () => (name === 'rain' ? 11 : name === 'ghibli' ? 8 : name === 'christmas' || name === 'cyberpunk' || name === 'xmen' || name === 'pirates' ? 3 : name === 'space' ? 2 : 0), // speech bubbles go above hats
    range([a, b]) {
      const r = SCENES[name].range ? SCENES[name].range() : [mini ? 0 : R(edgeW() * 0.7), w]; // not in the faded edge
      const lo = Math.max(a, left + r[0] * s), hi = Math.min(b, left + r[1] * s);
      return hi > lo ? [lo, hi] : [a, b];
    },
    spot([a, b]) {
      const x = SCENES[name].spot ? SCENES[name].spot() : null;
      return x == null ? null : clamp(toPage(x), a, b);
    },
    wear(c, pose, rows, blink) {
      const as = pose.startsWith('belly') ? 'sleep' : pose; // same head, just with paws in the air
      WEAR[name](c, HEAD[as], as, rows, blink);
    },
  };

  window.addEventListener('resize', refresh);
  new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  refresh();
})(window.Portfolio);
