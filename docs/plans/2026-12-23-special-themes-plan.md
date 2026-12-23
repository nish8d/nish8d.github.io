# Special themes: implementation plan

**Spec:** `docs/plans/2026-12-23-special-themes-design.md`
**Constraints:** no dependencies or build step; nothing drawn over the text; the four colour themes stay identical; no push without asking.

- [x] **1. Theme names** (`js/commands.js`, `tests/commands.test.js`): `P.SCENES = ['dune','christmas','summer','rain','odyssey']`,
      `P.THEMES` = colours + scenes; both listed by `theme`, completed by Tab, and `help` has one extra line. Tests first.
- [x] **2. Colours** (`style.css`): one variable set per scene; test checks body text is at least 4.5:1 on the background.
- [x] **3. Scene engine** (`js/scenes.js`, `index.html`): `#scene` canvas; `P.scene = { name(), lift(), headroom(), range(r), spot(r), wear(ctx, pose, rows, blink) }`.
- [x] **4. Meowch hooks** (`js/pet.js`): costume canvas, floor lift, walking range, favourite spot. No effect when `P.scene.name()` is null.
- [x] **5. Five scenes and costumes** (`js/scenes.js`).
- [x] **6. Browser checks:** every scene at 1920/1440/1280/390, every costume in every pose, theme switching, resizing,
      reduced motion, console errors, old themes compared with `main`, frame cost.
- [x] **7. Docs:** `docs/design.md`, layout list in `CLAUDE.md`.

**Review focus:** switching themes mid-animation; resizing across the narrow and phone limits; a saved scene theme on reload;
petting under the umbrella; bubbles staying readable on bright skies.
