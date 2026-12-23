# Portfolio site

Terminal-style portfolio for Nishad Bagul, live at https://nish8d.github.io (GitHub Pages, deployed from `main`).
Plain HTML/CSS/JS with no build step or dependencies. Read `docs/design.md` for the design and `docs/TODO.md` for open items and ideas.

## Commands

- Preview: `python3 -m http.server 8765`, then open http://localhost:8765 (`/#projects` runs a command on load)
- Tests: `node --test tests/*.test.js`

## Layout

- `js/content.js`: all text and links
- `js/commands.js`: command logic, no DOM
- `js/terminal.js`: rendering and input
- `js/pet.js`: Meowch, the pixel cat
- `js/moves.js`: what Meowch does for each action (several moves per action, shuffled)
- `js/scenes.js`: special themes (dune, christmas, summer, rain, odyssey, starwars, dc, cyberpunk, space, breakingbad, xmen, residentevil, ghibli, harrypotter, lotr, pirates): pixel scenes and Meowch's costumes

## Working preferences

- Ask before every push; pushing to `main` publishes the site.
- Keep phone numbers out of the site text (a test checks this).
- Keep the look minimal. The desktop layout is settled, so phone fixes must not change it.
- `cat` is only for files and projects. Meowch's commands are `stats`, `hi`, `pet`, `feed` and `play`, in their own help section.
- After the startup `whoami`, show only the `help` and `themes` chips, plus the one-line note about special themes.
