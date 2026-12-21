# Terminal Portfolio Implementation Plan

> Executed natively in-session (user said "build it").

**Goal:** Interactive terminal-style one-page portfolio for Nishad Bagul.
**Architecture:** Plain classic scripts (no ES modules, so `index.html` also works over `file://`).
Content lives in `js/content.js` as data; `js/commands.js` is pure (input string → output blocks) and
unit-tested in Node; `js/terminal.js` owns the DOM (prompt, history, tab, clicks, typing intro).
**Tech Stack:** HTML, CSS, vanilla JS; tests with `node --test`; screenshot check with headless Chrome.
**Spec:** `docs/design.md`

## Global Constraints
- No dependencies, no build step. No phone number anywhere.
- Prompt text: `nishad@portfolio:~$`. Green on black, one monospace font.
- Projects: Edgeio and Blue Winstream only. Unknown links are `#TODO` placeholders listed in content.js.

## Review Focus
1. Mixed case / extra whitespace (`  CAT  Edgeio `) → works like `cat edgeio`.
2. `cat` with no arg or unknown project → helpful message, not a crash.
3. HTML-like input (`echo <img onerror=...>`) → rendered as text, never injected.
4. Tab with ambiguous prefix (`e` → echo/education/experience/exit) → shows candidates.
5. Mobile / narrow screen → no horizontal overflow; hint chips usable.

---

### Task 1: Content + pure command engine
**Files:** Create `js/content.js`, `js/commands.js`, `tests/commands.test.js`
**Interfaces (produces):**
- `Portfolio.content` — `{ name, role, pitch, about[], experience[], projects{id:{title,stack,bullets,link}}, skills{}, education[], links{} }`
- `Portfolio.run(input: string) → { blocks: Block[], clear?: boolean }` where
  `Block = {type:'text', text} | {type:'link', text, href} | {type:'cmd', text}` lines (array of segments per line).
- `Portfolio.complete(prefix: string) → string[]` candidate completions of the whole input.
- `Portfolio.COMMANDS: string[]`
**Tests:** help lists every command; `cat edgeio` contains "Kafka" and a link; `cat nope` → "No such file";
`foo` → "command not found"; case/whitespace normalization; `echo <b>` returns text segment `<b>`;
`complete('ca')` → `['cat']`; `complete('cat e')` → `['cat edgeio']`; `complete('e')` length > 1;
`clear` sets `clear: true`; no output contains the phone number.

### Task 2: DOM terminal, styling, resume asset
**Files:** Create `index.html`, `style.css`, `js/terminal.js`, `assets/NishadB_Resume.pdf` (copy).
Renders segments with `textContent` only (links via `a.href`, cmd chips as buttons that run the command).
Intro auto-types `whoami` then hint chips. History ↑/↓, Tab completion, Ctrl+L clear, click focuses input.
**Verify:** headless Chrome screenshot of desktop and 390px-wide mobile; no console errors.
