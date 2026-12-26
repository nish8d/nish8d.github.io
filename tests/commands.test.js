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
  assert.strictEqual(P.run('open linkedin').open, 'https://www.linkedin.com/in/nishad8');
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
  assert.deepStrictEqual(P.complete('theme gr'), ['theme green']);
  // amber and dracula still work, but aren't offered anywhere
  assert.deepStrictEqual(P.complete('theme a'), []);
  for (const out of [list, textOf(P.run('help')), textOf(P.run('theme nope'))]) assert.doesNotMatch(out, /amber|dracula/);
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
  assert.match(textOf(P.run('pet')), /Meowch/);
  assert.strictEqual(P.run('feed').pet, 'feed');
  assert.strictEqual(P.run('cat').pet, 'meow');
  assert.strictEqual(P.run('cat edgeio').pet, undefined);
  assert.deepStrictEqual(P.complete('pe'), ['pet']);
});

test('no placeholder links are left', () => {
  assert.ok(!JSON.stringify(P.content).includes('#TODO'));
  assert.ok(!textOf(P.run('education')).includes('coming soon'));
  assert.ok(segs(P.run('education')).some((s) => s.type === 'link' && s.href.includes('drive.google.com')));
});

test('contact: email is a copy button, linkedin is a link', () => {
  const s = segs(P.run('contact'));
  const copy = s.find((x) => x.type === 'copy');
  assert.ok(copy, 'copy segment');
  assert.strictEqual(copy.value, P.content.links.email);
  assert.ok(s.some((x) => x.type === 'link' && x.href === 'https://www.linkedin.com/in/nishad8'));
  assert.ok(s.some((x) => x.type === 'link' && x.href === 'mailto:' + P.content.links.email));
});

test('git log shows the career timeline, newest first', () => {
  const res = P.run('git log');
  const txt = textOf(res);
  const lines = txt.split('\n').filter((l) => l.startsWith('* '));
  assert.strictEqual(lines.length, P.content.timeline.length);
  assert.match(lines[0], /^\* [0-9a-f]{7} \(HEAD -> main\)/);
  assert.match(txt, /edgeio/);
  assert.match(txt, /init: start B\.E\./);
  // hashes are stable between runs
  assert.strictEqual(textOf(P.run('git log')), txt);
  assert.ok(segs(res).some((s) => s.type === 'cmd' && s.text === 'cat edgeio'));
  assert.strictEqual(textOf(P.run('git log --oneline')), txt);
});

test('git status and unknown git subcommands', () => {
  assert.match(textOf(P.run('git status')), /working tree clean/);
  assert.match(textOf(P.run('git')), /usage/);
  assert.match(textOf(P.run('git push')), /not a git command|try/i);
  assert.deepStrictEqual(P.complete('git l'), ['git log']);
  assert.deepStrictEqual(P.complete('gi'), ['git']);
});

test('kubectl get pods -n skills lists skills as pods', () => {
  const txt = textOf(P.run('kubectl get pods -n skills'));
  assert.match(txt, /NAME\s+READY\s+STATUS/);
  for (const k of ['kafka', 'ffmpeg', 'docker', 'python', 'cuda']) assert.match(txt, new RegExp('^' + k + '-[a-z0-9]{5}', 'm'), k);
  assert.match(txt, /Running/);
  assert.strictEqual(textOf(P.run('kubectl get pods --namespace skills')), txt);
  assert.strictEqual(textOf(P.run('kubectl get pods -n skills', { cols: 200 })), txt);
});

test('kubectl narrow terminals drop columns', () => {
  const narrow = textOf(P.run('kubectl get pods -n skills', { cols: 40 }));
  assert.ok(!/RESTARTS/.test(narrow));
  assert.ok(narrow.split('\n').every((l) => l.length <= 40), narrow);
});

test('kubectl default namespace hints at skills', () => {
  const txt = textOf(P.run('kubectl get pods'));
  assert.match(txt, /No resources found in default namespace/);
  assert.ok(segs(P.run('kubectl get pods')).some((s) => s.type === 'cmd' && s.text === 'kubectl get pods -n skills'));
  assert.ok(segs(P.run('kubectl')).some((s) => s.type === 'cmd' && s.text === 'kubectl get pods -n skills'));
  assert.deepStrictEqual(P.complete('kub'), ['kubectl']);
  assert.deepStrictEqual(P.complete('kubectl g'), ['kubectl get pods -n skills']);
});

test('play starts a game', () => {
  assert.strictEqual(P.run('play').pet, 'play');
  assert.match(textOf(P.run('play')), /playtime/i);
});

test('stats reads the stats passed in ctx', () => {
  const now = Date.UTC(2026, 11, 21, 12);
  const stats = { pets: 5, feeds: 2, highfives: 3, lastFed: now - 2 * 60e3, firstSeen: Date.UTC(2026, 11, 1), now };
  const txt = textOf(P.run('stats', { cat: stats }));
  assert.match(txt, /meowch/i);
  assert.match(txt, /petted\s+5/);
  assert.match(txt, /fed\s+2/);
  assert.match(txt, /played\s+3/);
  assert.match(txt, /happy/);
  assert.match(txt, /2m ago/);
  assert.ok(segs(P.run('stats', { cat: stats })).some((s) => s.type === 'cmd' && s.text === 'play'));
  assert.strictEqual(P.run('stats').pet, undefined);
  assert.match(textOf(P.run('stats')), /petted\s+0/); // no ctx: zeros, no crash
  assert.strictEqual(textOf(P.run('meowch', { cat: stats })), txt); // the name works too
  assert.deepStrictEqual(P.complete('st'), ['stats']);
});

test('cat is only for files now', () => {
  assert.match(textOf(P.run('cat stats')), /No such file/);
  assert.deepStrictEqual(P.complete('cat s'), []);
});

test('help lists Meowch commands in their own section, after the rest', () => {
  const txt = textOf(P.run('help'));
  const lines = txt.split('\n');
  const sec = lines.findIndex((l) => /meowch commands/i.test(l));
  assert.ok(sec > 0, 'section header');
  const idx = (name) => lines.findIndex((l) => l.startsWith(name + ' '));
  for (const c of ['stats', 'pet', 'feed', 'play']) assert.ok(idx(c) > sec, c + ' under Meowch');
  for (const c of ['whoami', 'projects', 'clear', 'help']) assert.ok(idx(c) >= 0 && idx(c) < sec, c + ' before Meowch');
  assert.ok(!/cat stats/.test(txt));
});

test('cat mood follows time since last fed', () => {
  assert.strictEqual(P.catMood({ lastFed: 0, firstSeen: 0, now: 1 }), 'curious'); // never fed
  const h = 3600e3, now = 100 * 24 * h;
  const min = 60e3;
  assert.strictEqual(P.catMood({ lastFed: now - 4 * min, now }), 'happy');
  assert.strictEqual(P.catMood({ lastFed: now - 5 * min, now }), 'hungry');
  assert.strictEqual(P.catMood({ lastFed: now - 9 * min, now }), 'hungry');
  assert.strictEqual(P.catMood({ lastFed: now - 10 * min, now }), 'grumpy');
  assert.strictEqual(P.catMood({ lastFed: now - 4 * 24 * h, now }), 'grumpy');
});

test('whoami offers help and themes, with a note about the special ones', () => {
  const chipsOut = segs(P.run('whoami')).filter((s) => s.type === 'cmd').map((s) => s.text);
  assert.deepStrictEqual(chipsOut, ['help', 'themes']);
  assert.match(textOf(P.run('whoami')), /new: special themes/);
  assert.deepStrictEqual(P.run('themes'), P.run('theme')); // the chip lists them all
  assert.strictEqual(P.run('themes dune').theme, 'dune');
});

test('hi makes Meowch wave, listed under Meowch', () => {
  assert.strictEqual(P.run('hi').pet, 'wave');
  assert.strictEqual(P.run('hello').pet, 'wave');
  assert.strictEqual(P.run('hi meowch').pet, 'wave');
  const lines = textOf(P.run('help')).split('\n');
  const sec = lines.findIndex((l) => /meowch commands/i.test(l));
  assert.strictEqual(lines[sec + 1], 'Say hi to Meowch - the pixel cat.');
  assert.ok(lines.findIndex((l) => l.startsWith('hi ')) > sec);
});

const links = (c) => segs(P.run(c)).filter((s) => s.type === 'link').map((s) => [s.text, s.href]);

test('winstream links to its demo and source', () => {
  assert.deepStrictEqual(links('cat winstream'), [
    ['interactive demo', 'https://nish8d.github.io/winstreamapp/'],
    ['source on GitHub', 'https://github.com/nish8d/winstreamapp'],
  ]);
  assert.strictEqual(P.run('open winstream-demo').open, 'https://nish8d.github.io/winstreamapp/');
  assert.strictEqual(P.run('open winstream').open, 'https://github.com/nish8d/winstreamapp');
});

test('edgeio links to its demo and source', () => {
  const demo = 'https://nish8d.github.io/edgeio/';
  assert.deepStrictEqual(links('cat edgeio'), [
    ['interactive demo', demo],
    ['source on GitHub', 'https://github.com/nish8d/edgeio'],
  ]);
  assert.ok(links('projects').some(([, href]) => href === demo));
  assert.strictEqual(P.run('open edgeio').open, 'https://github.com/nish8d/edgeio');
  assert.strictEqual(P.run('open edgeio-demo').open, demo);
});

test('blip shows details, without a dead link while its repo is private', () => {
  assert.match(textOf(P.run('cat blip')), /CCTV Video Compression[\s\S]*81%[\s\S]*link coming soon/);
  assert.deepStrictEqual(links('cat blip'), []);
  assert.strictEqual(P.run('open blip').open, undefined);
  assert.match(textOf(P.run('open blip')), /coming soon/);
});

test('projects: the demo link never wraps, wide or narrow', () => {
  for (const cols of [103, 80, 46]) {
    const rows = P.run('projects', { cols }).blocks.filter((l) => l.some((s) => s.type === 'cmd'));
    assert.strictEqual(rows.length, 3);
    for (const l of rows) {
      if (l.some((s) => s.text === 'cat blip')) continue; // no demo
      assert.ok(l.some((s) => s.text === 'demo'));
      assert.ok(l.map((s) => s.text).join('').length + 2 <= cols, String(cols)); // +2: chip brackets
    }
  }
});

test('special themes: listed, settable, completed', () => {
  assert.deepStrictEqual(P.SCENES, ['dune', 'christmas', 'summer', 'rain', 'odyssey', 'starwars', 'dc', 'cyberpunk', 'space', 'breakingbad', 'xmen', 'residentevil', 'ghibli', 'harrypotter', 'lotr', 'pirates']);
  const list = textOf(P.run('theme'));
  const help = textOf(P.run('help'));
  for (const n of P.SCENES) {
    assert.strictEqual(P.run('theme ' + n).theme, n);
    assert.ok(list.includes('theme ' + n), n + ' in theme list');
    assert.ok(help.includes(n), n + ' in help');
  }
  assert.deepStrictEqual(P.complete('theme du'), ['theme dune']);
  assert.deepStrictEqual(P.complete('theme o'), ['theme odyssey']);
});

test('special themes: other spellings', () => {
  for (const s of ['star wars', 'star-wars', 'Star Wars', 'starwars']) assert.strictEqual(P.run('theme ' + s).theme, 'starwars', s);
  for (const s of ['dc comics', 'flash', 'the flash', 'DC']) assert.strictEqual(P.run('theme ' + s).theme, 'dc', s);
  for (const s of ['cyberpunk', 'Cyber Punk', 'cyber']) assert.strictEqual(P.run('theme ' + s).theme, 'cyberpunk', s);
  for (const s of ['breaking bad', 'Breaking-Bad', 'heisenberg']) assert.strictEqual(P.run('theme ' + s).theme, 'breakingbad', s);
  for (const s of ['x-men', 'X Men', 'wolverine']) assert.strictEqual(P.run('theme ' + s).theme, 'xmen', s);
  for (const s of ['resident evil', 'Resident-Evil']) assert.strictEqual(P.run('theme ' + s).theme, 'residentevil', s);
  const more = { 'studio ghibli': 'ghibli', totoro: 'ghibli', 'harry potter': 'harrypotter', 'Harry-Potter': 'harrypotter', 'lord of the rings': 'lotr', pirate: 'pirates' };
  for (const s in more) assert.strictEqual(P.run('theme ' + s).theme, more[s], s);
  assert.strictEqual(P.run('theme star').theme, undefined);
});

test('special themes: text colours are readable', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../style.css'), 'utf8');
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const n of P.SCENES) {
    const block = css.split('[data-theme="' + n + '"] {')[1];
    assert.ok(block, n + ' has colours');
    const get = (v) => block.split('}')[0].match(new RegExp('--' + v + ': (#[0-9a-f]{6})'))[1];
    const bg = lum(get('bg'));
    for (const v of ['fg', 'accent', 'prompt', 'bright', 'dim', 'err']) {
      const ratio = (lum(get(v)) + 0.05) / (bg + 0.05);
      assert.ok(ratio >= 4.5, n + ' --' + v + ' contrast ' + ratio.toFixed(2));
    }
  }
});

test('meowch moves: every action has several, all well formed', () => {
  require('../js/moves.js');
  const poses = ['walk1', 'walk2', 'sit', 'happy', 'eat', 'hi5', 'wave2', 'sleep', 'belly1', 'belly2', 'stretch'];
  assert.deepStrictEqual(Object.keys(P.MOVES).sort(), ['feed', 'pet', 'play', 'wave']);
  for (const [kind, list] of Object.entries(P.MOVES)) {
    assert.ok(list.length >= 3, kind);
    assert.strictEqual(new Set(list.map((m) => m.id)).size, list.length, kind + ' ids are unique');
    for (const m of list) {
      assert.ok(m.say, m.id + ' says something');
      for (let t = 0; t <= m.ms; t += 40) {
        assert.ok(poses.includes(m.pose(t)), m.id + ' pose at ' + t);
        if (m.lift) assert.ok(m.lift(t) >= 0 && m.lift(t) <= 6, m.id + ' hop fits the phone strip');
        const prop = m.prop && m.prop(t, 10);
        if (prop) assert.ok(prop.rows.length && Number.isFinite(prop.x) && prop.y >= 0 && prop.alpha >= 0, m.id + ' prop at ' + t);
      }
    }
  }
});

test('meowch moves: shuffled, all shown before any repeats, never twice in a row', () => {
  const next = P.moveShuffler();
  for (const kind of Object.keys(P.MOVES)) {
    const n = P.MOVES[kind].length, seen = [];
    for (let i = 0; i < n * 40; i++) seen.push(next(kind).id);
    for (let i = 0; i < seen.length; i += n) assert.strictEqual(new Set(seen.slice(i, i + n)).size, n, kind);
    for (let i = 1; i < seen.length; i++) assert.notStrictEqual(seen[i], seen[i - 1], kind);
  }
});
