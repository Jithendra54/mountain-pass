# STRADA — Passo Sera (recreation)

A browser driving game reverse-engineered from **[STRADA — Passo Sera](https://strada-passo-sera.lexn8.chatgpt.site/)** and rebuilt with [Three.js](https://threejs.org/).

> ⚠️ Note: The original game streams its car/scenery data as private binary bundles (`.car`, `.bin`) that could not be downloaded from this environment. This is a faithful **procedural recreation** — same concept, controls, and feel — with geometry generated in code rather than the original binary assets.

## Play

Open `index.html` in a modern browser, or serve the folder (e.g. `npx serve` / `python -m http.server`).

## Controls

| Key | Action |
|-----|--------|
| W / ↑ | Drive (accelerate) |
| S / ↓ | Brake / reverse |
| A / ← | Steer left |
| D / → | Steer right |
| C | Cycle camera (chase / hood / cockpit / track) |
| Esc | Pause / menu |

## Project structure

```
index.html        # Shell: canvas, HUD, loading screen, pause menu
css/style.css     # HUD and menu styling
js/game.js        # Game engine: Three.js renderer, car physics, road, scenery
```

## Tech

- [Three.js r160](https://unpkg.com/three@0.160.0/) (via import map / CDN)
- Vanilla JavaScript ES modules
- Custom car physics (engine torque, drag, auto gearshift, steering/grip)

## Credits

Original concept, name, and visual identity: **STRADA — Passo Sera** (lexn8).  
Three.js is MIT licensed (three.js authors).
