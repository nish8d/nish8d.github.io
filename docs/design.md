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
- `theme` command: green (default), amber, dracula, mono; saved in localStorage. Since 2026-12-23 only green and
  mono are listed; amber and dracula still work when typed.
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

## Round 3: sharing, new commands, cat memory

- **Link previews:** Open Graph + Twitter card tags in `index.html`. The image `assets/og.png` (1200x630)
  is a screenshot of the real site at 1.5x zoom, so text stays readable in small LinkedIn/Slack cards.
- **Favicon:** `assets/favicon.svg` (pixel cat face) plus `assets/apple-touch-icon.png` (180x180) for iOS.
- **404:** `404.html`, served by GitHub Pages for any missing URL. Uses absolute paths (`/style.css`)
  because it can be served at any depth. Prints `bash: cd: <path>: No such file or directory` and a `cd ~` link.
- **Copy email:** new segment type `{type:'copy', text, value}`; `contact` renders the email as a copy
  button (with a separate `write` mailto link). Clipboard API, falling back to `execCommand('copy')`.
- **`git log`:** career as commits, from `content.timeline` (newest first). Hashes are stable, derived from
  the text. Each line has a chip for the matching command. `git status` is a small easter egg.
- **`kubectl get pods -n skills`:** every skill from `content.skills` as a Running pod, NODE = skill group.
  The terminal passes `ctx.cols`; under ~60 columns only NAME and STATUS are shown so rows don't wrap.
  In `help` it appears as a short `[kubectl]` chip (segment `run` field = command it executes).
- **Cat memory:** `localStorage.cat = {pets, feeds, highfives, lastFed, firstSeen}`. Mood (`P.catMood`,
  pure, in commands.js): never fed = curious, fed < 5 min = happy, < 10 min = hungry, older = grumpy
  (`HUNGRY_AFTER` / `GRUMPY_AFTER` in commands.js).
  Hungry/grumpy cats say so in a bubble every 15-30 s while sitting.
- **Meowch:** the cat's name. Its commands (`stats`, `hi`, `pet`, `feed`, `play`) sit in their own "Meowch commands"
  section at the end of `help`. `meowch` is an alias for `stats`. `cat` is only for projects/files again,
  so `cat stats` is no longer a thing.
- **`play`:** high-five. The cat raises a paw (sprite `hi5`), a hand slides in from the right and taps it,
  sparkles, then "high five!". It's in help's Meowch section and in `stats`. The cat always faces right for this: `allowedRange` keeps room there.
- **`hi`** (also `hello`, `hey`): Meowch waves. Alternates sprites `hi5` (paw up) and `wave2` (paw dipped)
  every 220 ms for ~1.3 s, with a "hi!" bubble. No prop, no hearts, not counted in stats.
- After `whoami` at startup, the only suggestion chips are `[help]` and `[themes]` (since 2026-12-23), with a one-line
  note about the special themes. Help's Meowch section is introduced
  with "Say hi to Meowch - the pixel cat."

## Special themes (2026-12-23)
`theme dune|christmas|summer|rain|odyssey|starwars|dc|cyberpunk|space|breakingbad|xmen|residentevil|ghibli|harrypotter|lotr|pirates`: just for fun, opt-in only. Full design in
`docs/plans/2026-12-23-special-themes-design.md`.
- Terminal text and layout never change; these themes only swap its colors. The scene is a canvas in the
  empty space right of the text (on phones, inside the cat's floor strip), drawn at the cat's pixel size.
- `js/scenes.js` has one object per scene: `still` (painted once per size), `move` (every frame, 20 fps),
  `ground` (rows below the cat's feet), and optionally `range` (where it may walk), `spot` (favorite place)
  `lift` (bobbing) and `pace` (walking speed). `WEAR` holds the costumes, placed with the `HEAD` table for each cat pose.
- To add a scene: add its name to `SCENES` in `commands.js`, colors in `style.css` (`--pet` is the cat,
  `--bowl` the food bowl), then its object and costume in `scenes.js`.
- Rare events: sandworm (dune), sleigh (christmas), slow lightning (rain), shooting star (odyssey),
  lightspeed jump and dogfights (starwars), green light (dc).
- **starwars:** hangar deck above a planet; Meowch in a Jedi robe with a blue lightsaber (raised for `hi` and
  `play`, switched off to eat and sleep), and a droid that follows. Also accepts `theme star wars`.
- **dc:** comic-print city at night with a bat signal and a caped hero always flying loops overhead; Meowch is the Flash (`pace` 8, red blur and lightning
  trail while running). Also accepts `theme dc comics` and `theme flash`.
- **cyberpunk:** neon megacity with signs, flying traffic, a maglev, a ramen stall and a winking cat hologram, all
  mirrored in the wet street; Meowch has a visor, mohawk, neon-trimmed jacket and a chrome leg.
- **space:** Meowch as an astronaut on the Moon: `bounce` makes the walk float, footprints fade; Earth, a station,
  a rover, a lander with a paw flag, and a rocket launch now and then.
- **breakingbad:** New Mexico desert with an RV, element tiles spelling Me Ow, tumbleweeds and a pizza on the roof;
  Meowch has the hat, glasses, goatee and yellow suit. A kitten in a beanie and hoodie
  follows along and says "yo!" (`follow` in scenes.js, shared with the starwars droid). Deliberately no drug references: this is a work portfolio.
  Also accepts `theme breaking bad` and `theme heisenberg`.
- **xmen:** the school at sunset with a giant robot over the trees; Meowch is Wolverine, with cat versions of Cyclops
  (optic blast) and Storm. The crest is a paw, no official logos. Also accepts `theme x-men` and `theme wolverine`.
- **residentevil:** foggy manor and graveyard; Meowch is a rookie cop whose flashlight turns the zombie cats around.
  A typewriter table is the safe spot. Spooky, no gore. Also accepts `theme resident evil`.
- **ghibli:** a bus stop in a sunshower. Leaf umbrella, a big round forest spirit, soot sprites that run from Meowch,
  and a cat bus now and then. Also `theme studio ghibli`, `theme totoro`.
- **harrypotter:** castle by a lake, floating candles, the school train, owl post, and a silver cat cast from
  Meowch's wand. Also `theme harry potter`.
- **lotr:** the round green door at dusk, a wizard cat for company (`follow`), nine walkers on the hill, fireworks, and
  an Eye that watches Meowch. Also `theme lord of the rings`.
- **pirates:** on deck; the horizon tilts instead of the floor, so the deck is its own layer (`st.deck`). Parrot
  (`follow`), treasure, skull island with ears, and a curious kraken. Also `theme pirate`.

## Meowch's moves (2026-12-23)
Each action has several moves, dealt from a shuffled deck: all are shown before any repeats, never the same twice in a row.
- `pet`: head strokes, belly rub, chin scratch. `feed`: kibble, leaping for a fish, milk.
  `play`: high-five, yarn ball, laser dot. `hi`: wave, hops, spin, stretch.
- `js/moves.js` holds them as data and functions of time (pose, hop height, prop, events), without DOM, so tests
  can check them. `js/pet.js` plays them. To add one, add an entry to the action's list.
- A new cat pose also needs an entry in `HEAD` in `js/scenes.js`, so costumes line up.
- Terminal replies are neutral ("playtime! Meowch is ready.") because the move is picked by the pet, not the command.
  `stats` counts all games as `played`; the stored key is still `highfives`, so old counts carry over.
- Reduced motion: only the speech bubble changes.
