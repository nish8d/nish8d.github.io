// Pure command engine: input string -> output lines. No DOM access here.
// A line is an array of segments: {type:'text'|'link'|'cmd', text, href?, cls?}
(function (P) {
  const c = P.content;

  // ---- segment helpers ----
  const t = (text, cls) => ({ type: 'text', text, cls });
  const a = (text, href) => ({ type: 'link', text, href });
  const cmd = (text) => ({ type: 'cmd', text });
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

  const MAIN = ['about', 'projects', 'experience', 'skills', 'education', 'resume', 'contact', 'help'];
  const PROJECT_IDS = Object.keys(c.projects);
  const LINK_TARGETS = ['github', 'linkedin', 'resume', 'email'].concat(PROJECT_IDS);
  const THEMES = ['green', 'amber', 'dracula', 'mono'];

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
    ['pet', 'pet the cat'],
    ['feed', 'give the cat a treat'],
    ['theme <name>', 'colors: ' + THEMES.join(', ')],
    ['clear', 'clear the screen (Ctrl+L)'],
    ['help', 'this list'],
  ];

  const handlers = {
    help() {
      const out = [head('Available commands'), blank()];
      for (const [name, desc] of HELP) {
        const label = name.includes('<') ? t(name) : cmd(name);
        out.push(line(label, t(' '.repeat(Math.max(1, 16 - name.length)) + desc, 'dim')));
      }
      out.push(blank(), line(t('Tip: click any highlighted command, use Tab to complete, ↑/↓ for history.', 'dim')));
      return out;
    },

    whoami() {
      return [
        line(t(c.name, 'title')),
        line(t(c.role, 'accent')),
        line(t(c.pitch)),
        blank(),
        line(t('try: ', 'dim'), ...chips(MAIN)),
      ];
    },

    about() {
      return [head('About'), blank(), ...c.about.map((s) => line(t(s))), blank(), line(t('see also: ', 'dim'), ...chips(['projects', 'experience']))];
    },

    projects() {
      const out = [head('Projects'), blank()];
      for (const id of PROJECT_IDS) {
        const p = c.projects[id];
        out.push(line(cmd('cat ' + id), t('  ' + p.title, ''), t('  [' + p.stack + ']', 'dim')));
      }
      out.push(blank(), line(t('More on GitHub: ', 'dim'), a(c.links.github.replace('https://', ''), c.links.github)));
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
      out.push(line(t('- ', 'bullet'), maybeLink(c.certificates.text, c.certificates.link)));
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
        line(t('email     ', 'accent'), a(L.email, 'mailto:' + L.email)),
        line(t('github    ', 'accent'), a(L.github.replace('https://', ''), L.github)),
        line(t('linkedin  ', 'accent'), maybeLink('linkedin', L.linkedin)),
      ];
    },

    open(args) {
      const target = normalizeFile(args[0] || '');
      const L = c.links;
      const map = { github: L.github, linkedin: L.linkedin, resume: L.resume, email: 'mailto:' + L.email };
      PROJECT_IDS.forEach((id) => (map[id] = c.projects[id].link));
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
        ['Stack', 'kafka · ffmpeg · docker · pytorch'],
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
      return { blocks: [line(t('purrrr... the cat leans into your hand.', 'dim'))], pet: 'pet' };
    },

    feed() {
      return { blocks: [line(t('you toss a treat. nom nom.', 'dim'))], pet: 'feed' };
    },

    theme(args) {
      const name = (args[0] || '').toLowerCase();
      if (!name) return [line(t('usage: theme <name>   ', 'dim'), ...chips(THEMES.map((n) => 'theme ' + n)))];
      if (!THEMES.includes(name)) return [line(t('theme: unknown theme "' + args[0] + '". Try ', 'err'), ...chips(THEMES.map((n) => 'theme ' + n)))];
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

  const ALIASES = { '?': 'help', 'ls-projects': 'projects', work: 'experience', cv: 'resume', 'whoami?': 'whoami' };
  // Public commands (shown in help, Tab-completed). Easter eggs (sudo, rm, exit) stay hidden.
  const COMMANDS = ['help', 'whoami', 'about', 'projects', 'cat', 'experience', 'skills', 'education', 'resume', 'contact', 'open', 'ls', 'neofetch', 'history', 'echo', 'date', 'theme', 'pet', 'feed', 'clear'];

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
    const pool = name === 'cat' ? PROJECT_IDS : name === 'open' ? LINK_TARGETS : name === 'ls' ? ['projects'] : name === 'theme' ? THEMES : [];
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
  P.suggest = suggest;
  P.banner = banner;
  P.THEMES = THEMES;
  P.complete = complete;
  P.COMMANDS = COMMANDS;
})(typeof window !== 'undefined' ? window.Portfolio : global.Portfolio);
