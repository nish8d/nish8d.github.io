// Runs every special theme against a stand-in page, with no browser. The point is switching themes while Meowch
// is already on screen: a scene that only works on a fresh load fails here.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = (name) => fs.readFileSync(path.join(__dirname, '..', 'js', name), 'utf8');

function page({ width, height, cat }) {
  const state = { now: 5000, frames: [], observers: [], draws: 0 };
  const context = () => new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : k === 'fillRect' ? (...a) => { assert.ok(a.every(Number.isFinite), 'fillRect(' + a + ')'); } : k === 'drawImage' ? () => { state.draws++; } : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  const element = () => { const c = context(); return { style: {}, setAttribute() {}, getContext: () => c, offsetHeight: 26, getBoundingClientRect: () => ({ right: 980 }) }; };
  const root = { dataset: {} };
  const phone = width < 600;
  const window = {
    Portfolio: {}, addEventListener() {},
    matchMedia: (q) => ({ matches: q.includes('max-width') ? phone : false }),
  };
  const sandbox = {
    window, innerWidth: width, innerHeight: height,
    document: { documentElement: root, body: { appendChild() {} }, createElement: element, getElementById: element },
    getComputedStyle: () => ({ getPropertyValue: () => '44px' }),
    performance: { now: () => state.now },
    requestAnimationFrame: (f) => state.frames.push(f),
    MutationObserver: class { constructor(f) { state.observers.push(f); } observe() {} },
  };
  vm.createContext(sandbox);
  for (const f of ['content.js', 'commands.js', 'scenes.js']) vm.runInContext(file(f), sandbox);
  const P = window.Portfolio;
  P.catPos = () => cat;
  return {
    P, state,
    theme(name) { root.dataset.theme = name; state.observers.forEach((f) => f()); },
    run(seconds) {
      for (const end = state.now + seconds * 1000; state.now < end;) { state.now += 250; state.frames.splice(0).forEach((f) => f(state.now)); }
    },
  };
}

for (const [size, width, height, x] of [['desktop', 1440, 900, 1200], ['phone', 390, 844, 150]]) {
  test('every special theme runs after switching without a refresh: ' + size, () => {
    const cat = { x, dir: 1, asleep: false };
    const p = page({ width, height, cat });
    p.theme('green');
    for (const name of p.P.SCENES) {
      p.theme(name);
      assert.strictEqual(p.P.scene.name(), name);
      for (const dir of [1, -1]) { cat.dir = dir; for (let i = 0; i < 6; i++) { cat.x += dir * 8; p.run(5); } }
      const before = p.state.draws;
      p.run(1);
      assert.ok(p.state.draws > before, name + ' stopped drawing');
    }
  });
}

test('an error in one scene does not freeze the next one', () => {
  const p = page({ width: 1440, height: 900, cat: { x: 1200, dir: 1, asleep: false } });
  p.theme('dune');
  const good = p.P.catPos;
  p.P.catPos = () => { throw new Error('broken scene'); };
  assert.throws(() => p.theme('dc'), /broken scene/);
  assert.throws(() => p.run(0.2), /broken scene/);
  p.P.catPos = good;
  p.theme('rain');
  const before = p.state.draws;
  p.run(1);
  assert.ok(p.state.draws > before);
});
