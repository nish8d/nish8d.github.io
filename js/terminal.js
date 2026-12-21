// DOM layer: renders command output, handles typing, history, Tab completion, ghost
// suggestions, the block cursor, themes, the status bar and clicks.
(function (P) {
  const $ = (id) => document.getElementById(id);
  const output = $('output');
  const input = $('input');
  const ghost = $('ghost');
  const cursor = $('cursor');
  const promptLine = $('prompt-line');
  const term = $('term');
  const PROMPT = 'nishad@portfolio:~$';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const LINE_DELAY = reduceMotion ? 0 : 10;

  const history = [];
  let histIdx = 0;
  let busy = false;

  // ---- rendering (textContent only: user input is never parsed as HTML) ----
  function renderSegment(seg) {
    if (seg.type === 'link') {
      const el = document.createElement('a');
      el.href = seg.href;
      el.textContent = seg.text;
      if (/^https?:/.test(seg.href)) { el.target = '_blank'; el.rel = 'noopener'; }
      return el;
    }
    if (seg.type === 'cmd') {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cmd';
      el.textContent = seg.text;
      el.addEventListener('click', (e) => { e.stopPropagation(); submit(seg.run || seg.text, true); });
      return el;
    }
    if (seg.type === 'copy') {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'copy';
      el.textContent = seg.text;
      el.title = 'click to copy';
      el.addEventListener('click', (e) => { e.stopPropagation(); copyText(seg.value, el); });
      return el;
    }
    const el = document.createElement('span');
    if (seg.cls) el.className = seg.cls;
    el.textContent = seg.text;
    return el;
  }

  // Clipboard API needs https or localhost; fall back to a hidden textarea elsewhere.
  async function copyText(value, el) {
    let ok = false;
    try { await navigator.clipboard.writeText(value); ok = true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    const lineEl = el.parentElement;
    const note = lineEl.querySelector('.copied') || document.createElement('span');
    note.className = 'copied dim';
    note.textContent = ok ? '  ✓ copied' : '  (copy failed, select it instead)';
    lineEl.appendChild(note);
    clearTimeout(note._t);
    note._t = setTimeout(() => note.remove(), 2500);
  }

  function printLine(segs, extraClass) {
    const div = document.createElement('div');
    div.className = 'line' + (extraClass ? ' ' + extraClass : '');
    segs.forEach((s) => div.appendChild(renderSegment(s)));
    output.appendChild(div);
    return div;
  }

  async function printLines(lines) {
    for (const l of lines) {
      printLine(l);
      if (LINE_DELAY) { scrollToBottom(); await sleep(LINE_DELAY); }
    }
  }

  function echoCommand(text) {
    const div = printLine([], 'cmd-echo');
    const p = document.createElement('span');
    p.className = 'prompt';
    p.textContent = PROMPT;
    const c = document.createElement('span');
    c.className = 'typed';
    c.textContent = text;
    div.append(p, c);
    return c;
  }

  function scrollToBottom() {
    window.scrollTo(0, document.documentElement.scrollHeight);
  }

  // ---- themes ----
  function applyTheme(name) {
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem('theme', name); } catch (e) { /* private mode */ }
  }

  // ---- status bar ----
  const WINDOW_OF = { whoami: 'whoami', about: 'whoami', projects: 'projects', cat: 'projects', experience: 'experience', contact: 'contact', resume: 'contact' };
  function setActiveWindow(text) {
    const first = text.trim().split(/\s+/)[0].toLowerCase();
    const win = WINDOW_OF[first];
    if (!win) return;
    document.querySelectorAll('.sb-windows button').forEach((b) => b.classList.toggle('active', b.dataset.cmd === win));
  }
  document.querySelectorAll('.sb-windows button').forEach((b) =>
    b.addEventListener('click', (e) => { e.stopPropagation(); submit(b.dataset.cmd, true); }));

  function tickClock() {
    const d = new Date();
    $('sb-clock').textContent = d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) + ' ' +
      d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  tickClock();
  setInterval(tickClock, 15000);

  // ---- executing ----
  async function execute(text) {
    const trimmed = text.trim();
    if (trimmed) history.push(trimmed);
    histIdx = history.length;
    setActiveWindow(text);
    const cols = Math.floor(output.clientWidth / charW) || 80;
    const res = P.run(text, { history: history.slice(), cols, cat: P.catStats ? P.catStats() : null });
    if (res.clear) { output.textContent = ''; return; }
    if (res.theme) applyTheme(res.theme);
    if (res.pet) window.dispatchEvent(new CustomEvent('pet:action', { detail: res.pet }));
    await printLines(res.blocks);
    if (res.blocks.length) printLine([]); // spacer after output
    if (res.open) window.open(res.open, res.open.startsWith('mailto:') ? '_self' : '_blank', 'noopener');
  }

  async function typeOut(text) {
    const span = echoCommand('');
    for (const ch of text) {
      span.textContent += ch;
      scrollToBottom();
      await sleep(40 + Math.random() * 40);
    }
    await sleep(140);
  }

  async function submit(text, animated) {
    if (busy) return;
    busy = true;
    const wasTyping = document.activeElement === input;
    input.value = '';
    updateOverlay();
    promptLine.classList.add('busy');
    if (animated && !reduceMotion) await typeOut(text);
    else echoCommand(text);
    await execute(text);
    promptLine.classList.remove('busy');
    busy = false;
    scrollToBottom();
    if (wasTyping) input.focus({ preventScroll: true });
    else focusInput();
  }

  function focusInput() {
    // Avoid popping the mobile keyboard on every chip tap.
    if (window.matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
  }

  // ---- block cursor + ghost suggestion overlay ----
  let charW = 9;
  function measureChar() {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit';
    probe.textContent = 'x'.repeat(50);
    input.parentElement.appendChild(probe);
    charW = probe.getBoundingClientRect().width / 50 || charW;
    probe.remove();
    updateOverlay();
  }

  function updateOverlay() {
    const val = input.value;
    const pos = input.selectionStart == null ? val.length : input.selectionStart;
    const scroll = input.scrollLeft;
    cursor.style.left = pos * charW - scroll + 'px';
    cursor.style.minWidth = charW + 'px';
    const sug = pos === val.length ? P.suggest(val) : null;
    ghost.textContent = sug ? sug.slice(val.length) : '';
    // Like fish: the cursor shows the char under it, or the ghost's first char, inverted.
    cursor.textContent = val[pos] || ghost.textContent[0] || ' ';
    ghost.style.left = val.length * charW - scroll + 'px';
    cursor.classList.toggle('unfocused', document.activeElement !== input);
  }

  let typingTimer;
  function markTyping() {
    cursor.classList.add('typing');
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => cursor.classList.remove('typing'), 500);
  }

  input.addEventListener('input', () => { markTyping(); updateOverlay(); });
  input.addEventListener('focus', updateOverlay);
  input.addEventListener('blur', updateOverlay);
  input.addEventListener('scroll', updateOverlay);
  document.addEventListener('selectionchange', () => { if (document.activeElement === input) updateOverlay(); });
  window.addEventListener('resize', measureChar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureChar);

  // ---- Tab completion ----
  function commonPrefix(list) {
    return list.reduce((acc, s) => { let i = 0; while (i < acc.length && acc[i] === s[i]) i++; return acc.slice(0, i); });
  }

  function handleTab() {
    const val = input.value;
    const matches = P.complete(val);
    if (matches.length === 1) {
      input.value = matches[0] + ' ';
    } else if (matches.length > 1) {
      const prefix = commonPrefix(matches);
      if (prefix.length > val.trim().length) {
        input.value = prefix;
      } else {
        echoCommand(val);
        printLine(matches.map((m) => ({ type: 'cmd', text: m })).flatMap((s, i) => (i ? [{ type: 'text', text: '  ' }, s] : [s])));
        scrollToBottom();
      }
    }
    updateOverlay();
  }

  function acceptGhost() {
    if (!ghost.textContent) return false;
    input.value += ghost.textContent;
    input.setSelectionRange(input.value.length, input.value.length);
    updateOverlay();
    return true;
  }

  // ---- keys ----
  input.addEventListener('keydown', (e) => {
    if (busy) { e.preventDefault(); return; }
    const atEnd = input.selectionStart === input.value.length;
    if (e.key === 'Enter') {
      e.preventDefault();
      submit(input.value, false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      handleTab();
    } else if ((e.key === 'ArrowRight' || e.key === 'End') && atEnd) {
      if (acceptGhost()) e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (histIdx > 0) { histIdx--; input.value = history[histIdx]; }
      updateOverlay();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx < history.length - 1) { histIdx++; input.value = history[histIdx]; }
      else { histIdx = history.length; input.value = ''; }
      updateOverlay();
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      output.textContent = '';
    } else if (e.key === 'c' && e.ctrlKey && !window.getSelection().toString()) {
      e.preventDefault();
      echoCommand(input.value + '^C');
      input.value = '';
      updateOverlay();
    }
  });

  // Clicking empty space focuses the prompt, but don't steal text selections.
  term.addEventListener('click', () => {
    if (!window.getSelection().toString()) input.focus({ preventScroll: true });
  });

  // ---- the cat blinks now and then ----
  if (!reduceMotion) {
    (function blinkLoop() {
      setTimeout(() => {
        const eyes = document.querySelectorAll('.eyes');
        eyes.forEach((e) => (e.textContent = '-.-'));
        setTimeout(() => { eyes.forEach((e) => (e.textContent = 'o.o')); blinkLoop(); }, 180);
      }, 3000 + Math.random() * 4000);
    })();
  }

  // ---- boot ----
  (async function boot() {
    measureChar();
    busy = true;
    promptLine.classList.add('busy');
    await printLines(P.banner());
    printLine([]);
    printLine([{ type: 'text', text: 'Last login: ' + new Date().toDateString() + ' on ttys001', cls: 'dim' }]);
    printLine([]);
    busy = false;
    await submit('whoami', true);
    // Deep link: site.com/#projects runs "projects" after the intro.
    // #toggle-goatcounter is GoatCounter's own switch for not counting your visits: not a command.
    const rawHash = decodeURIComponent(location.hash.slice(1));
    const hash = rawHash === 'toggle-goatcounter' ? '' : rawHash.replace(/[-_]/g, ' ').trim();
    if (hash) await submit(hash, true);
  })();
})(window.Portfolio);
