# Mountain Pass

A browser driving game built with [Three.js](https://threejs.org/).

## Play

**Play online:** https://jithendra54.github.io/strada-passo-sera/

Or open `index.html` in a modern browser, or serve the folder (e.g. `npx serve` / `python -m http.server`).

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

Three.js is MIT licensed (three.js authors).
