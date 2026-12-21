# Terminal Portfolio — Design

Date: 2026-12-21

## Intent
A personal portfolio for Nishad Bagul (Data Engineer · DevOps) that looks and behaves like a Linux
terminal. Audience: colleagues and employers who want to get to know him and his work, grab his
resume, and follow links to his projects. The terminal theme reflects the actual work (edge devices,
SSH, Docker, streaming services), not just decoration.

## Goals
- Interactive shell: visitors type commands and get output.
- Usable by non-Linux people: every command is also clickable.
- Resume downloadable; project and profile links reachable in one or two steps.
- Minimal, fast, no dependencies.

## Non-goals
- Blog, multiple pages, CMS, analytics.
- A real shell or filesystem emulation beyond what the commands need.

## Anti-goals
- A visitor landing on a blank prompt and not knowing what to do.
- Gimmicks (boot sequences, long fake loading) that delay seeing content.

## Approaches considered
1. **Plain HTML/CSS/JS, no framework — chosen.** Three files plus a data file, no build, free hosting
   on GitHub Pages. Shell behavior hand-written.
2. xterm.js — most authentic, but canvas-style rendering makes clickable links and accessibility awkward.
3. React/framework — build pipeline is overkill for one page.

## Design
**Files**
- `index.html` — markup shell (output area + input line).
- `style.css` — black background, green text (#33ff66-ish), one monospace font, subtle cursor blink.
- `content.js` — all text content as data (bio, experience, projects, skills, links). Editing content
  never touches logic.
- `terminal.js` — prompt, command parsing, history, tab completion, rendering.
- `assets/NishadB_Resume.pdf` — the resume.

**On load:** auto-types `whoami`, prints name, role, one-line pitch, then a hint line of clickable
commands: `about projects experience skills education resume contact help`.

**Commands**
- `help` — list commands, each clickable.
- `whoami` / `about` — summary.
- `projects` / `ls projects` — lists Edgeio and Winstream (clickable).
- `cat <project>` / `open <project>` — details from resume bullets, stack, GitHub link.
- `experience` — Blue (DevOps & Data Engineer, DevOps Intern), Orchid intern.
- `skills` — grouped as on the resume.
- `education` — B.E. Rizvi (8.84 CGPA), HSC.
- `resume` — short note plus download link to the PDF.
- `contact` — email, LinkedIn, GitHub as links.
- `clear`, `history`, `echo`, `date`, `ls`.
- Easter eggs: `sudo`, `rm -rf /`, `exit`, `neofetch` (styled system-info card about Nishad).
- Unknown command → `command not found: x — try 'help'`.

**Shell feel:** Up/Down arrow history, Tab completion for commands and project names, click anywhere
focuses the input, prompt `nishad@portfolio:~$`. Mobile: input still works; hint chips are the main
navigation.

**Content:** Projects shown: Edgeio and Blue Winstream only (Upup omitted for now). Certificates and
Forjanna appear under `about` or `education`.

## Calls made by Claude (correct if wrong)
- **Phone number left off** the site (public pages get scraped); email, LinkedIn, GitHub shown.
- Green-on-black color scheme.
- Hosting target: GitHub Pages (static, free).

## Polish pass (2026-12-21, agreed with Nishad item by item)
- Prompt follows output and sits at the bottom of the screen when scrolled (no 40vh empty padding).
- ASCII **cat** banner above the intro (original art); eyes blink occasionally. Hidden art on phones.
- tmux-style status bar fixed to the bottom; its "windows" (`0:whoami 1:projects 2:experience
  3:contact`) are clickable nav. Trial: keep only if it looks good.
- Blinking block cursor (custom, replaces native caret); solid while typing.
- Subtle CRT glow on accent text + very faint scanlines.
- Output prints line by line (~10 ms/line).
- Fish-style ghost suggestion while typing; → or End accepts; Tab still completes.
- Self-hosted JetBrains Mono (400/700, OFL) in `assets/fonts/`.
- `theme` command: green (default), amber, dracula, mono; saved in localStorage.
- Deferred to `docs/TODO.md`: `systemctl status winstream` after Winstream has a public deployment.

## Pixel pet (2026-12-21)
Nishad: a pixel pet roaming the screen, **only in empty space**, nothing else on the site changes.
- Original one-color pixel cat (own sprite frames: walk ×2, sit, sleep), drawn in the theme's
  `--accent` with the glow; crisp `image-rendering: pixelated`, ~48px wide.
- Walks along the floor just above the tmux bar, **only in the gutter right of the text column**
  (Nishad: "put the cat to the right"). Gutter too narrow (phones, small windows) → hidden.
- Phones (≤600px) only: a fixed, always-empty 44px floor strip (`#floor`) sits above the tmux bar;
  the cat roams it full width. Desktop/laptop layout unchanged (verified by layout metrics diff).
  The status bar clock is hidden on phones (it overlapped `3:contact`).
- `pet`/click: a pixel hand strokes its head (eyes shut), hearts, "purr". `feed`: a kibble bowl
  appears on the side with room, the cat bobs its head eating, kibble empties, "nom!".
- States: walk → sit → (idle 25 s, no input) sleep with `z`s; wakes on input or click.
- Click: meow bubble + hearts. Commands `pet` (hearts, purr) and `feed` (treat); bare `cat` meows.
- `prefers-reduced-motion`: sits still in the gutter. Separate file `js/pet.js`, listens for a
  `pet` event the terminal dispatches; the command engine stays DOM-free.
- Calls by Claude: no cursor-following; not shown in help's main chip row (listed in `help`).

## Left open
- GitHub links for Edgeio and Winstream — placeholders until provided.
- LinkedIn URL and certificates URL — placeholders until provided.
