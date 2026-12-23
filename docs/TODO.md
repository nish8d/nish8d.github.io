# Portfolio checklist

- [x] Add Edgeio GitHub link (`js/content.js` → `projects.edgeio.link`)
- [x] Add Winstream GitHub link (`projects.winstream.link`)
- [x] Add LinkedIn URL (`links.linkedin`)
- [x] Add certificates URL (`certificates.link`)
- [x] Public Winstream demo: https://nish8d.github.io/winstreamapp/ (`projects.winstream.demo`)
- [ ] Then add `systemctl status winstream` command: green `● active (running)` header with real
      uptime / CPU / RAM figures from the public deployment
- [x] Put the site on GitHub Pages (`nish8d.github.io`)
- [x] Visitor stats: GoatCounter script in `index.html` and `404.html` (dashboard: https://nish8d.goatcounter.com)
- [ ] Maybe later: count which commands visitors run (GoatCounter events)
- [ ] If the site's look changes a lot, regenerate the link-preview image `assets/og.png` (1200x630)

- [ ] Retro mini game (agreed 2026-12-23): a side-scrolling level the visitor plays as Meowch, running, jumping and
      collecting fish. Playable, not just a theme; needs a design for controls on phones and how to start and quit

## Ideas (suggested 2026-12-22, none agreed yet)

Suggested start: 1, 5, 7 and 9, then 11.

1. Case studies: `cat edgeio --deep` / `cat winstream --deep` (problem, ASCII architecture, decisions, what broke, results)
2. Demo previews: screenshot or short recording inside each project
3. A third project from the other public repos
4. `blog` command with two or three short write-ups
5. Plain one-page version at `/plain` for people who don't want to type commands
6. Structured data (name, role, profiles) and a sitemap for search engines
7. Descriptions, demo links and topics on the `edgeio` and `winstreamapp` GitHub repos
8. README for this repo and a GitHub profile README
9. Run the tests on every push with GitHub Actions
10. `top`: live-looking process list, with meowch at 99% CPU
11. `incident`: mini game where the visitor brings a camera stream back up
12. Ctrl+R history search
