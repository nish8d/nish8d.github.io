// Pure command engine: input string -> output lines. No DOM access here.
// A line is an array of segments: {type:'text'|'link'|'cmd', text, href?, cls?}
(function (P) {
  const c = P.content;

  // ---- segment helpers ----
  const t = (text, cls) => ({ type: 'text', text, cls });
  const a = (text, href) => ({ type: 'link', text, href });
  // `run` (optional) is what a chip executes when it differs from its label.
  const cmd = (text, run) => (run ? { type: 'cmd', text, run } : { type: 'cmd', text });
  const copy = (text, value) => ({ type: 'copy', text, value });
  const line = (...segs) => segs;
  const blank = () => [t('')];
  const head = (s) => line(t(s, 'head'));
  const bullet = (s) => line(t('- ' + s, 'bullet'));
  const isTodo = (href) => !href || href === '#TODO';
  // Link, or a dim "(link coming soon)" when the URL is still a placeholder.
  const maybeLink = (label, href) => (isTodo(href) ? t(label + ' (link coming soon)', 'dim') : a(label, href));
  const chips = (names) => {
    const out = [];
    names.forEach((n, i) => { if (i) out.push(t('  ')); out.push(cmd(n)); });
    return out;
  };

  // Short stable hex/alnum ids (fake commit hashes, pod suffixes) derived from text.
  function hashOf(str, len, alphabet) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    let out = '';
    for (let i = 0; i < len; i++) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; out += alphabet[h % alphabet.length]; }
    return out;
  }
  const HEX = '0123456789abcdef';
  const ALNUM = 'bcdfghjklmnpqrstvwxz2456789'; // kubectl-style pod suffix alphabet

  // The pet's mood, from how long ago it was last fed. Shared with pet.js.
  const HOUR = 3600e3;
  const MIN = 60e3;
  const HUNGRY_AFTER = 5 * MIN;
  const GRUMPY_AFTER = 10 * MIN;
  function catMood(st) {
    if (!st || !st.lastFed) return 'curious';
    const since = (st.now || Date.now()) - st.lastFed;
    if (since < HUNGRY_AFTER) return 'happy';
    if (since < GRUMPY_AFTER) return 'hungry';
    return 'grumpy';
  }
  function ago(ms) {
    if (ms < 60e3) return 'just now';
    if (ms < HOUR) return Math.floor(ms / 60e3) + 'm ago';
    if (ms < 48 * HOUR) return Math.floor(ms / HOUR) + 'h ago';
    return Math.floor(ms / (24 * HOUR)) + 'd ago';
  }

  const PROJECT_IDS = Object.keys(c.projects);
  const LINK_TARGETS = ['github', 'linkedin', 'resume', 'email'].concat(PROJECT_IDS, PROJECT_IDS.filter((id) => c.projects[id].demo).map((id) => id + '-demo'));
  const COLORS = ['green', 'mono'];
  const HIDDEN_COLORS = ['amber', 'dracula']; // no longer listed, but still work for anyone who uses them
  const SCENES = ['dune', 'christmas', 'summer', 'rain', 'odyssey', 'starwars', 'dc', 'cyberpunk', 'space', 'breakingbad', 'xmen', 'residentevil', 'ghibli', 'harrypotter', 'lotr', 'pirates']; // colors plus a pixel scene, see scenes.js
  const THEME_ALIASES = { dccomics: 'dc', flash: 'dc', theflash: 'dc', cyber: 'cyberpunk', heisenberg: 'breakingbad', wolverine: 'xmen', studioghibli: 'ghibli', totoro: 'ghibli', potter: 'harrypotter', lordoftherings: 'lotr', pirate: 'pirates' };
  const THEMES = COLORS.concat(SCENES);

  // Original ASCII cat peeking over the edge, with a speech bubble. The eyes are
  // their own segment so the terminal can make them blink.
  function banner() {
    const msg = ' meow! ';
    const cls = 'cat';
    const pad = (s) => s.padEnd(17);
    return [
      line(t(pad('      /\\_/\\') + '.' + '-'.repeat(msg.length) + '.', cls)),
      line(t('     ( ', cls), t('o.o', cls + ' eyes'), t(' )     ' + '<' + msg + '|', cls)),
      line(t(pad(' ====m=====m====') + "'" + '-'.repeat(msg.length) + "'", cls)),
    ];
  }

  const HELP = [
    ['whoami', 'who is this?'],
    ['about', 'a bit more about me'],
    ['projects', 'things I have built'],
    ['cat <project>', 'details for a project, e.g. cat edgeio'],
    ['experience', 'where I have worked'],
    ['skills', 'tools I use'],
    ['education', 'degrees and certificates'],
    ['resume', 'download my resume (PDF)'],
    ['contact', 'email, GitHub, LinkedIn'],
    ['open <target>', 'open a link: github, linkedin, resume, edgeio...'],
    ['neofetch', 'system info'],
    ['ls', 'list files'],
    ['history', 'commands you have run'],
    ['echo <text>', 'print text'],
    ['date', 'current date'],
    ['git log', 'my career, as commits'],
    ['kubectl', 'my skills, as pods', 'kubectl get pods -n skills'],
    ['theme <name>', 'colors: ' + COLORS.join(', ')],
    ['theme <scene>', 'special themes: ' + SCENES.join(', ')],
    ['clear', 'clear the screen (Ctrl+L)'],
    ['help', 'this list'],
  ];
  // Meowch is the pixel cat. Its commands get their own section in help.
  const HELP_MEOWCH = [
    ['stats', 'how Meowch is doing'],
    ['hi', 'Meowch waves back'],
    ['pet', 'pet Meowch'],
    ['feed', 'give Meowch a treat'],
    ['play', 'play with Meowch'],
  ];

  const handlers = {
    help() {
      const rows = (list) => list.map(([name, desc, run]) => {
        const isCmd = !name.includes('<');
        const label = isCmd ? cmd(name, run) : t(name);
        const w = name.length + (isCmd ? 2 : 0); // chips render with [ ]
        return line(label, t(' '.repeat(Math.max(1, 18 - w)) + desc, 'dim'));
      });
      const out = [head('Available commands'), blank(), ...rows(HELP)];
      out.push(blank(), head('Meowch commands'), line(t('Say hi to Meowch - the pixel cat.', 'dim')), blank(), ...rows(HELP_MEOWCH));
      out.push(blank(), line(t('Tip: click any highlighted command, use Tab to complete, ↑/↓ for history.', 'dim')));
      return out;
    },

    whoami() {
      return [
        line(t(c.name, 'title')),
        line(t(c.role, 'accent')),
        line(t(c.pitch)),
        blank(),
        line(t('try: ', 'dim'), ...chips(['help', 'themes'])),
        line(t('new: special themes, little worlds for Meowch', 'dim')),
      ];
    },

    about() {
      return [head('About'), blank(), ...c.about.map((s) => line(t(s))), blank(), line(t('see also: ', 'dim'), ...chips(['projects', 'experience']))];
    },

    // Title + demo, then stack below, so the demo link never wraps onto its own line.
    // Narrow screens: chip + demo, then title, then stack.
    projects(args, ctx) {
      const out = [head('Projects'), blank()];
      const chipW = Math.max(...PROJECT_IDS.map((id) => ('cat ' + id).length)) + 2; // chips render with [ ]
      const wide = ((ctx && ctx.cols) || 80) >= 80;
      for (const id of PROJECT_IDS) {
        const p = c.projects[id];
        const demo = p.demo ? [t('  '), a('demo', p.demo)] : [];
        if (wide) out.push(line(cmd('cat ' + id), t(' '.repeat(chipW - ('cat ' + id).length) + p.title), ...demo));
        else out.push(line(cmd('cat ' + id), ...demo), line(t(p.title)));
        out.push(line(t(' '.repeat(wide ? chipW + 2 : 0) + p.stack, 'dim')), blank());
      }
      out.push(line(t('More on GitHub: ', 'dim'), a(c.links.github.replace('https://', ''), c.links.github)));
      return out;
    },

    cat(args) {
      if (!args.length) return { pet: 'meow', blocks: [...banner(), blank(), line(t('usage: cat <project>   (try: ', 'dim'), ...chips(PROJECT_IDS.map((i) => 'cat ' + i)), t(')', 'dim'))] };
      const id = normalizeFile(args[0]);
      const files = { 'about.txt': 'about', 'contact.txt': 'contact', 'skills.txt': 'skills', 'resume.pdf': 'resume' };
      if (files[id]) return handlers[files[id]]([]);
      const p = c.projects[id];
      if (!p) return [line(t('cat: ' + args[0] + ': No such file or directory. Try ', 'err'), cmd('projects'))];
      return [
        line(t(p.title, 'title')),
        line(t(p.stack, 'accent'), t('   ' + p.period, 'dim')),
        blank(),
        ...p.bullets.map(bullet),
        blank(),
        ...(p.demo ? [line(t('→ ', 'dim'), a('interactive demo', p.demo))] : []),
        line(t('→ ', 'dim'), maybeLink('source on GitHub', p.link)),
      ];
    },

    experience() {
      const out = [head('Experience')];
      for (const e of c.experience) {
        out.push(blank(), line(t(e.title, 'title'), t(' @ ' + e.org, 'accent')), line(t(e.period, 'dim')));
        e.bullets.forEach((b) => out.push(bullet(b)));
      }
      return out;
    },

    skills() {
      const out = [head('Skills'), blank()];
      const w = Math.max(...Object.keys(c.skills).map((k) => k.length)) + 2;
      for (const [k, v] of Object.entries(c.skills)) out.push(line(t(k.padEnd(w), 'accent'), t(v)));
      return out;
    },

    education() {
      const out = [head('Education')];
      for (const e of c.education) {
        out.push(blank(), line(t(e.title, 'title'), t(' — ' + e.org, 'accent')), line(t(e.detail + '   ' + e.period, 'dim')));
      }
      out.push(blank(), head('Certificates & activities'), blank());
      c.certificates.items.forEach((s) => out.push(bullet(s)));
      out.push(line(t('→ ', 'dim'), maybeLink(c.certificates.text, c.certificates.link)), blank());
      out.push(bullet('Co-Founder, Forjanna (For the Jan): social impact venture connecting brands with grassroots causes.'));
      return out;
    },

    resume() {
      return [
        line(t('Data Engineer · DevOps. Python, Kafka, FFmpeg, Docker, edge devices.', '')),
        line(t('→ ', 'dim'), a('download NishadB_Resume.pdf', c.links.resume)),
      ];
    },

    contact() {
      const L = c.links;
      return [
        head('Contact'),
        blank(),
        line(t('email     ', 'accent'), copy(L.email, L.email), t('  '), a('write', 'mailto:' + L.email)),
        line(t('github    ', 'accent'), a(L.github.replace('https://', ''), L.github)),
        line(t('linkedin  ', 'accent'), maybeLink(L.linkedin.replace('https://www.', ''), L.linkedin)),
        blank(),
        line(t('click the email to copy it.', 'dim')),
      ];
    },

    open(args) {
      const target = normalizeFile(args[0] || '');
      const L = c.links;
      const map = { github: L.github, linkedin: L.linkedin, resume: L.resume, email: 'mailto:' + L.email };
      PROJECT_IDS.forEach((id) => {
        map[id] = c.projects[id].link;
        if (c.projects[id].demo) map[id + '-demo'] = c.projects[id].demo;
      });
      if (!target) return [line(t('usage: open <target>   targets: ' + LINK_TARGETS.join(', '), 'dim'))];
      if (!(target in map)) return [line(t('open: unknown target "' + args[0] + '". targets: ' + LINK_TARGETS.join(', '), 'err'))];
      if (isTodo(map[target])) return [line(t('open: ' + target + ' link coming soon.', 'dim'))];
      return { blocks: [line(t('opening ', 'dim'), a(map[target], map[target]))], open: map[target] };
    },

    ls(args) {
      if (args[0] && normalizeFile(args[0]) === 'projects') return [line(...PROJECT_IDS.flatMap((id, i) => [i ? t('  ') : t(''), cmd('cat ' + id)]))];
      return [line(t('projects/', 'accent'), t('  '), t('about.txt'), t('  '), t('skills.txt'), t('  '), t('contact.txt'), t('  '), t('resume.pdf'))];
    },

    neofetch() {
      const art = [
        '   _  ______  ',
        '  / |/ / __ ) ',
        ' /    / __  | ',
        '/_/|_/_____/  ',
        '              ',
        '              ',
        '              ',
        '              ',
      ];
      const info = [
        [null, 'nishad@portfolio'],
        [null, '----------------'],
        ['OS', 'Linux (edge-tested)'],
        ['Role', c.role],
        ['Uptime', 'since 2022 (B.E. Computer Eng.)'],
        ['Shell', 'python, bash, powershell'],
        ['Stack', 'kafka · ffmpeg · docker · timescaledb'],
        ['Contact', c.links.email],
      ];
      return art.map((row, i) => {
        const [k, v] = info[i];
        return k ? line(t(row, 'accent art'), t(k + ': ', 'accent'), t(v)) : line(t(row, 'accent art'), t(v, i === 0 ? 'title' : 'dim'));
      });
    },

    history(args, ctx) {
      const h = (ctx && ctx.history) || [];
      if (!h.length) return [line(t('no history yet', 'dim'))];
      return h.map((s, i) => line(t(String(i + 1).padStart(4) + '  ', 'dim'), t(s)));
    },

    echo(args, ctx, raw) {
      return [line(t(raw.replace(/^\s*echo\s?/i, '')))];
    },

    date() {
      return [line(t(new Date().toString()))];
    },

    pet() {
      return { blocks: [line(t('purrrr... Meowch loves that.', 'dim'))], pet: 'pet' };
    },

    feed() {
      return { blocks: [line(t('snack time! Meowch comes running. nom nom.', 'dim'))], pet: 'feed' };
    },

    stats(args, ctx) {
      return catStats(ctx);
    },

    hi() {
      return { blocks: [line(t('you wave at Meowch. Meowch says hi back!', 'dim'))], pet: 'wave' };
    },

    play() {
      return { blocks: [line(t('playtime! Meowch is ready.', 'dim'))], pet: 'play' };
    },

    git(args) {
      const sub = (args[0] || '').toLowerCase();
      if (sub === 'log') return gitLog();
      if (sub === 'status') {
        return [line(t('On branch main')), line(t("Your branch is up to date with 'origin/main'.")), blank(), line(t('nothing to commit, working tree clean'))];
      }
      if (!sub) return [line(t('usage: git <command>   try: ', 'dim'), ...chips(['git log', 'git status']))];
      return [line(t("git: '" + args[0] + "' is not a git command here. try: ", 'err'), ...chips(['git log', 'git status']))];
    },

    kubectl(args, ctx) {
      const a0 = args.map((x) => x.toLowerCase());
      const ns = (() => {
        const i = a0.findIndex((x) => x === '-n' || x === '--namespace');
        if (i >= 0) return a0[i + 1] || '';
        const eq = a0.find((x) => x.startsWith('--namespace='));
        return eq ? eq.split('=')[1] : 'default';
      })();
      const hint = line(t('try: ', 'dim'), cmd('kubectl get pods -n skills'));
      if (a0[0] !== 'get' || !/^(pods?|po)$/.test(a0[1] || '')) return [line(t('usage: kubectl get pods -n <namespace>', 'dim')), hint];
      if (ns !== 'skills') return [line(t('No resources found in ' + (ns || 'default') + ' namespace.')), hint];
      return kubePods((ctx && ctx.cols) || 200);
    },

    theme(args) {
      let name = (args[0] || '').toLowerCase();
      const known = (n) => THEMES.includes(n) || HIDDEN_COLORS.includes(n);
      if (!known(name)) { // "star wars", "star-wars", "dc comics", "the flash"
        const joined = args.join('').toLowerCase().replace(/[-_]/g, '');
        name = THEME_ALIASES[joined] || joined;
      }
      const pick = (names) => chips(names.map((n) => 'theme ' + n));
      const scenes = line(t('special themes: ', 'dim'), ...pick(SCENES));
      if (!name) return [line(t('usage: theme <name>   ', 'dim'), ...pick(COLORS)), scenes];
      if (!known(name)) return [line(t('theme: unknown theme "' + args[0] + '". Try ', 'err'), ...pick(COLORS)), scenes];
      return { blocks: [line(t('theme set to ' + name, 'dim'))], theme: name };
    },

    clear() {
      return { blocks: [], clear: true };
    },

    sudo() {
      return [line(t('nishad is not in the sudoers file. This incident will be reported.', 'err'))];
    },

    rm(args) {
      if (args.join(' ').includes('-rf')) return [line(t('Nice try. This filesystem is read-only, and so is my patience for it.', 'err'))];
      return [line(t('rm: permission denied', 'err'))];
    },

    exit() {
      return [line(t('There is no escape. Try ', 'dim'), cmd('help'))];
    },
  };

  function gitLog() {
    const out = [];
    for (const c0 of c.timeline) {
      const hash = hashOf(c0.date + c0.msg, 7, HEX);
      const segsL = [t('* ', 'accent'), t(hash, 'accent'), t(' ')];
      if (c0.ref) segsL.push(t('(' + c0.ref + ') ', 'title'));
      segsL.push(t(c0.date.padEnd(9), 'dim'), t(c0.msg));
      if (c0.cmd) segsL.push(t('  '), cmd(c0.cmd));
      out.push(line(...segsL));
    }
    return out;
  }

  // Skills as pods. On narrow screens, keep only NAME and STATUS so rows don't wrap.
  function kubePods(cols) {
    const rows = [];
    for (const [group, list] of Object.entries(c.skills)) {
      const node = group.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
      for (const raw of list.split(',')) {
        const name = raw.trim().toLowerCase().replace(/^apache /, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        rows.push({ name: name + '-' + hashOf(name, 5, ALNUM), node });
      }
    }
    const nameW = Math.max(4, ...rows.map((r) => r.name.length)) + 3;
    const nodeW = Math.max(4, ...rows.map((r) => r.node.length));
    const wide = nameW + 'READY   STATUS    RESTARTS   '.length + nodeW <= cols;
    const fmt = (n, ready, status, restarts, node) =>
      wide ? n.padEnd(nameW) + ready.padEnd(8) + status.padEnd(10) + restarts.padEnd(11) + node : n.padEnd(nameW) + status;
    const out = [line(t(fmt('NAME', 'READY', 'STATUS', 'RESTARTS', 'NODE'), 'dim'))];
    for (const r of rows) {
      const s0 = fmt(r.name, '1/1', 'Running', '0', r.node);
      const i = s0.indexOf('Running');
      out.push(line(t(s0.slice(0, i)), t('Running', 'accent'), t(s0.slice(i + 7), 'dim')));
    }
    return out;
  }

  function catStats(ctx) {
    const st = Object.assign({ pets: 0, feeds: 0, highfives: 0, lastFed: 0, firstSeen: 0 }, ctx && ctx.cat);
    const now = st.now || Date.now();
    const mood = catMood(Object.assign({}, st, { now }));
    const MOOD_TEXT = { curious: 'curious (has never been fed)', happy: 'happy', hungry: 'hungry, try feeding it', grumpy: 'grumpy, it has been a while' };
    const row = (k, v) => line(t(k.padEnd(15), 'accent'), t(String(v)));
    const out = [head("Meowch's stats"), blank(), row('mood', MOOD_TEXT[mood])];
    if (st.lastFed) out.push(row('last fed', ago(now - st.lastFed)));
    out.push(row('petted', st.pets), row('fed', st.feeds), row('played', st.highfives));
    if (st.firstSeen) out.push(row('friends since', new Date(st.firstSeen).toDateString().slice(4)));
    out.push(blank(), line(t('try: ', 'dim'), ...chips(['pet', 'feed', 'play'])), line(t('(Meowch remembers you in this browser)', 'dim')));
    return out;
  }

  const ALIASES = { themes: 'theme', meowch: 'stats', hello: 'hi', hey: 'hi', '?': 'help', 'ls-projects': 'projects', work: 'experience', cv: 'resume', 'whoami?': 'whoami' };
  // Public commands (shown in help, Tab-completed). Easter eggs (sudo, rm, exit) stay hidden.
  const COMMANDS = ['help', 'whoami', 'about', 'projects', 'cat', 'experience', 'skills', 'education', 'resume', 'contact', 'open', 'ls', 'neofetch', 'history', 'echo', 'date', 'git', 'kubectl', 'theme', 'clear', 'stats', 'hi', 'pet', 'feed', 'play'];

  function normalizeFile(s) {
    return String(s).toLowerCase().replace(/^\.?\/?/, '').replace(/^projects\//, '').replace(/\/$/, '').replace(/\.md$/, '');
  }

  function run(input, ctx) {
    const raw = String(input || '');
    const parts = raw.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return { blocks: [] };
    let name = parts[0].toLowerCase();
    const args = parts.slice(1);
    name = ALIASES[name] || name;
    const fn = handlers[name];
    if (!fn) return { blocks: [line(t('command not found: ' + parts[0] + '. Try ', 'err'), cmd('help'))] };
    const res = fn(args, ctx, raw);
    return Array.isArray(res) ? { blocks: res } : res;
  }

  // Completes the whole input line; returns full candidate lines.
  function complete(input) {
    const raw = String(input || '').replace(/^\s+/, '').toLowerCase();
    const parts = raw.split(/\s+/);
    if (parts.length <= 1) return COMMANDS.filter((n) => n.startsWith(parts[0] || ''));
    const [name, arg] = parts;
    if (name === 'kubectl') return ['kubectl get pods -n skills'].filter((x) => x.startsWith(raw.trimEnd()));
    const pool = name === 'cat' ? PROJECT_IDS : name === 'git' ? ['log', 'status'] : name === 'open' ? LINK_TARGETS : name === 'ls' ? ['projects'] : name === 'theme' ? THEMES : [];
    return pool.filter((x) => x.startsWith(arg || '')).map((x) => name + ' ' + x);
  }

  // Fish-style ghost text: the first completion that extends exactly what was typed.
  function suggest(input) {
    const raw = String(input || '');
    if (!raw.trim()) return null;
    const hit = complete(raw).find((c) => c.startsWith(raw) && c !== raw);
    return hit || null;
  }

  P.run = run;
  P.catMood = catMood;
  P.suggest = suggest;
  P.banner = banner;
  P.THEMES = THEMES;
  P.SCENES = SCENES;
  P.complete = complete;
  P.COMMANDS = COMMANDS;
})(typeof window !== 'undefined' ? window.Portfolio : global.Portfolio);
