const test = require('node:test');
const assert = require('node:assert');

global.Portfolio = {};
require('../js/content.js');
require('../js/commands.js');
const P = global.Portfolio;

// Flatten output into plain text for easy assertions.
const textOf = (res) =>
  res.blocks.map((line) => line.map((s) => s.text).join('')).join('\n');
const segs = (res) => res.blocks.flat();

test('help lists every command', () => {
  const out = textOf(P.run('help'));
  for (const c of P.COMMANDS) assert.ok(out.includes(c), `missing ${c}`);
});

test('cat edgeio shows project details and a link', () => {
  const res = P.run('cat edgeio');
  assert.match(textOf(res), /Kafka/);
  assert.match(textOf(res), /source on GitHub/);
});

test('cat winstream works', () => {
  assert.match(textOf(P.run('cat winstream')), /RTSP/);
});

test('cat unknown and cat with no arg are handled', () => {
  assert.match(textOf(P.run('cat nope')), /No such file/);
  assert.match(textOf(P.run('cat')), /usage/i);
});

test('unknown command', () => {
  assert.match(textOf(P.run('foo')), /command not found: foo/);
});

test('case and whitespace are normalized', () => {
  assert.strictEqual(textOf(P.run('  CAT   Edgeio ')), textOf(P.run('cat edgeio')));
});

test('empty input produces no output', () => {
  assert.deepStrictEqual(P.run('   ').blocks, []);
});

test('echo returns raw text segments, never markup', () => {
  const res = P.run('echo <img src=x onerror=alert(1)>');
  assert.strictEqual(textOf(res), '<img src=x onerror=alert(1)>');
  assert.ok(segs(res).every((s) => s.type === 'text'));
});

test('easter eggs respond', () => {
  assert.match(textOf(P.run('sudo rm -rf /')), /sudoers/);
  assert.match(textOf(P.run('rm -rf /')), /read-only/);
});

test('open placeholder and real targets', () => {
  assert.match(textOf(P.run('open linkedin')), /coming soon/);
  assert.strictEqual(P.run('open github').open, 'https://github.com/nish8d');
  assert.match(textOf(P.run('open nope')), /unknown target/);
});

test('clear sets the clear flag', () => {
  assert.strictEqual(P.run('clear').clear, true);
});

test('completion', () => {
  assert.deepStrictEqual(P.complete('ca'), ['cat']);
  assert.deepStrictEqual(P.complete('cat e'), ['cat edgeio']);
  assert.deepStrictEqual(P.complete('cat w'), ['cat winstream']);
  assert.ok(P.complete('e').length > 1);
  assert.deepStrictEqual(P.complete('zzz'), []);
});

test('phone number never appears', () => {
  for (const c of P.COMMANDS) {
    assert.ok(!textOf(P.run(c)).includes('8356015873'), c);
  }
  assert.ok(!JSON.stringify(P.content).includes('8356015873'));
});

test('suggest: ghost completion of the current input', () => {
  assert.strictEqual(P.suggest('exp'), 'experience');
  assert.strictEqual(P.suggest('cat e'), 'cat edgeio');
  assert.strictEqual(P.suggest('  EXP'), null); // only when it extends exactly what was typed
  assert.strictEqual(P.suggest(''), null);
  assert.strictEqual(P.suggest('xyz'), null);
  assert.strictEqual(P.suggest('help'), null); // nothing left to add
});

test('theme command', () => {
  assert.strictEqual(P.run('theme amber').theme, 'amber');
  assert.strictEqual(P.run('THEME Dracula').theme, 'dracula');
  assert.strictEqual(P.run('theme nope').theme, undefined);
  assert.match(textOf(P.run('theme nope')), /unknown theme/);
  const list = textOf(P.run('theme'));
  for (const th of P.THEMES) assert.ok(list.includes(th), th);
  assert.deepStrictEqual(P.complete('theme a'), ['theme amber']);
});

test('banner is the peeking cat', () => {
  const b = P.banner();
  assert.strictEqual(b.length, 3);
  assert.ok(b.flat().every((s) => s.type === 'text'));
  const txt = b.map((l) => l.map((s) => s.text).join('')).join('\n');
  assert.match(txt, /=+m=+m=+/); // paws over the edge
  assert.ok(b.flat().some((s) => (s.cls || '').includes('eyes'))); // eyes can blink
});

test('pet commands emit a pet action', () => {
  assert.strictEqual(P.run('pet').pet, 'pet');
  assert.match(textOf(P.run('pet')), /purr/i);
  assert.strictEqual(P.run('feed').pet, 'feed');
  assert.strictEqual(P.run('cat').pet, 'meow');
  assert.strictEqual(P.run('cat edgeio').pet, undefined);
  assert.deepStrictEqual(P.complete('pe'), ['pet']);
});
