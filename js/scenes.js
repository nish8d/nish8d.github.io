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

  // ==== RAIN ====
  const RAIN = {
    ground: () => (mini ? 1 : 7),
    still(c) {
      sky(c, ['#0c121b', '#141e2b', '#20303f', '#34495a'], 0, h);
      st.win = [];
      const block = (seed, base, minH, varH, col, lit) => {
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
      };
      if (mini) { block(9, G, 6, 9, '#121b26', '#5f6f62'); px(c, 0, G - 1, w, h, '#1c2733'); return; }
      block(5, G - 6, 48, 40, '#1b2937', '#3e4f56');
      block(9, G - 3, 24, 28, '#111a25', '#8f8052');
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

  const SCENES = { dune: DUNE, christmas: CHRISTMAS, summer: SUMMER, rain: RAIN, odyssey: ODYSSEY };

  // ==== COSTUMES ====
  // Where the head is in each cat pose: x/y of the left ear tip, then the face's left edge and eye row.
  const HEAD = {
    walk1: [11, 1, 11, 4], walk2: [11, 1, 11, 4], sit: [11, 0, 11, 3], happy: [11, 0, 11, 3], eat: [11, 2, 9, 5],
    hi5: [9, 0, 9, 3], wave2: [9, 0, 9, 3], lounge: [11, 5, 11, 8], sleep: [11, 6, 11, 8],
  };
  const WEAR = {
    dune(c, [, , fx, ey], pose, rows, blink) {
      // desert suit over the body, never over the face
      rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) {
        if (row[x] !== '#' || y < ey + 2 || (pose === 'sleep' ? x > 10 : pose !== 'walk1' && pose !== 'walk2' && x < 7) || (x === 15 && y < 7)) continue;
        px(c, x, y, 1, 1, (x + y) % 4 === 0 ? '#cbb498' : '#8c7664');
      } });
      if (pose !== 'happy' && pose !== 'sleep' && !blink) { px(c, fx + 1, ey, 1, 1, '#2f8cff'); px(c, fx + 3, ey, 1, 1, '#2f8cff'); }
      // nose tube: from the nose, across the cheek, looping down into the chest of the suit
      px(c, fx + 2, ey + 1, 4, 1, '#17110f');
      if (pose === 'sleep') return;
      px(c, fx + 5, ey + 2, 1, 1, '#17110f');
      px(c, fx + 3, ey + 3, 2, 1, '#17110f');
      px(c, fx + 2, ey + 4, 1, 1, '#17110f');
    },
    christmas(c, [hx, hy, , ey], pose) {
      const hat = ['...rr...', '..rrrrww', '.rrrr.ww', '.rrrr...', 'wwwwwww.'];
      sprite(c, hat, hx - 1, hy - 3, { r: '#e03a3a', w: '#ffffff' });
      if (pose === 'sleep' || pose === 'eat' || pose === 'lounge') return;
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
      else if (pose !== 'sleep' && pose !== 'eat') { px(c, 8, 6, 2, 5, '#a82f35'); px(c, 9, 6, 4, 1, '#c43c3c'); px(c, 13, 6, 1, 1, '#ffe2a0'); }
    },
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
    if (now - last >= (reduceMotion ? 1000 : FRAME_MS) - 4) { last = now; frame(now); } // browsers pause this in hidden tabs
    requestAnimationFrame(loop);
  }
  function refresh() {
    resize();
    if (name && !running) { running = true; requestAnimationFrame(loop); }
  }

  const toPage = (x) => left + (x - CAT_W / 2) * s; // scene x of the cat's middle -> its CSS left
  P.scene = {
    name: () => name,
    lift: () => (h - G + bob) * s,
    headroom: () => (name === 'rain' ? 11 : name === 'christmas' ? 3 : 0), // speech bubbles go above hats
    range([a, b]) {
      const r = SCENES[name].range ? SCENES[name].range() : [mini ? 0 : R(edgeW() * 0.7), w]; // not in the faded edge
      const lo = Math.max(a, left + r[0] * s), hi = Math.min(b, left + r[1] * s);
      return hi > lo ? [lo, hi] : [a, b];
    },
    spot([a, b]) {
      const x = SCENES[name].spot ? SCENES[name].spot() : null;
      return x == null ? null : clamp(toPage(x), a, b);
    },
    wear(c, pose, rows, blink) { WEAR[name](c, HEAD[pose], pose, rows, blink); },
  };

  window.addEventListener('resize', refresh);
  new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  refresh();
})(window.Portfolio);
