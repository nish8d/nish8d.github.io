# Special themes: design

Date: 2026-12-23 · Branch: `special-themes`

## Intent
Five themes that are mostly just for fun: small artistic pixel displays built around Meowch.
Visitors turn them on with `theme <name>`; the default look does not change.

## Decided by Nishad
- Themes: `dune`, `christmas`, `summer`, `rain`, `odyssey` (Homer's).
- The terminal on the left keeps its text, layout and behaviour. Only its colours change, like `theme amber`.
- Full-colour pixel scenes drawn in code.
- Work stays on a separate branch.

## Approaches
1. **Full-colour canvas scenes (picked):** animated, fit any gutter width, no image files; the most drawing code.
2. Single-colour scenes: closer to the minimal look, but much less striking.
3. Ready-made images or GIFs: detailed, but heavy, crop badly, and Meowch can't interact with them.

## Scenes
| Theme | Backdrop | Meowch | Moving parts |
|---|---|---|---|
| dune | layered dunes, big sun, two moons | stillsuit nose tube | ship circling above Meowch, blowing sand, a distant sandworm now and then |
| christmas | night sky, snowy hills, lit tree, presents beside Meowch | Santa hat | falling snow, twinkling lights, a sleigh crossing now and then |
| summer | sun, sea, beach, palm, parasol | sunglasses, mostly lounging on a towel | waves, gulls, a distant sailboat |
| rain | grey clouds, city skyline, lamp post, puddles | umbrella | rain that splashes off the umbrella, ripples, soft distant lightning |
| odyssey | starry dusk, wine-dark sea, cyclops island, sirens' rock | laurel wreath, on the deck of a Greek ship | ship bobbing, oars, waves, the cyclops' eye blinking |

All art is original: no film logos, stills or copied designs.

## How it fits
- `js/scenes.js` (new): one `#scene` canvas, one draw function per theme. Runs only while a special theme is on.
- The canvas starts right of the text column, ends at the status bar, sits behind Meowch, ignores clicks,
  and fades into the page background on its left edge.
- `js/pet.js`: draws the costume over every pose, including when Meowch turns around. The scene can limit
  where Meowch walks (the ship's deck) and lift the floor (bobbing). `pet`, `feed`, `play`, `hi` still work.
- `js/commands.js`: the new names work in `theme` and Tab completion, listed separately as scenes.
- `style.css`: one colour set per theme, with body text at 4.5:1 contrast or better.
- Phones: a mini scene inside Meowch's existing 44px strip. The layout does not move.
- Windows too narrow for Meowch today (about 600 to 1100px) get the colours only.
- Reduced motion: one still frame. Hidden tab: animation pauses. Lightning is slow and dim, never a strobe.

## Non-goals
- Switching on by season or date, sound, new Meowch commands, changes to the four existing themes.

## Failure would be
- Anything drawn over the text, a sluggish terminal, or a Meowch you can't recognise.

## Checks
- Existing tests pass, plus new ones for the theme names and completion.
- Screenshots of every scene at 1920, 1440, 1280 and 390px wide, and of each costume in every pose.
- With the four existing themes, the page looks the same as on `main`.
