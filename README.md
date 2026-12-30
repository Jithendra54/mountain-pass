# STRADA — Passo Sera

A static, self-hosted copy of the **STRADA — Passo Sera** browser driving game, packaged to run directly from this repository / GitHub Pages with no dependency on the original website.

**Play:** https://jithendra54.github.io/mountain-pass/

## The game

Take the wheel on a 24 km alpine road from Lago di Sera to the Italian coast at Punta Stella. The game includes:

- Three sports cars
- Six stages along the route
- Time trials and race mode
- Time of day (Journey / Afternoon / Sunset), weather and sky settings
- Procedural audio, adaptive quality, multiple camera views and assists

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Drive |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `C` | Cycle camera |
| `Esc` | Pause / menu |

Touch controls and gamepad input are supported. Settings (quality, camera, assists, audio, controls and progress) are stored in the browser's `localStorage`.

## Repository layout

```
index.html                 Game shell, inline pack manifest and preload hints
assets/                    Game bundle (Three.js-based) and stylesheet
models/                    Packed model groups, terrain tiles, vehicles and props
surface/                   Terrain, foliage, water and sky textures
plates/                    Loading-screen photography
sound/                     Soundtrack (Afterglow, Highline)
strada.png                 Social preview image
.nojekyll                  Serve files as-is on GitHub Pages
```

`index.html` contains the `strada-packs` manifest. The game reads models packed into the gzip-compressed `models/set-*.bin` groups through byte ranges, and also loads the loose `models/*.bin` terrain tiles directly, so keep the `models/` directory structure intact.

## Run locally

The game uses ES modules, WebGL 2 and byte-range fetching, so it must be served over HTTP (opening `index.html` from `file://` will not work):

```bash
# from the repository root
python -m http.server 8123 --bind 127.0.0.1
# then open http://127.0.0.1:8123/
```

Or deploy the repository as-is with GitHub Pages (the `main` branch root is published automatically).

## Notes

- The copy replaces the original host with relative paths only; social metadata points at the GitHub Pages URL.
- A Cloudflare bot-detection script that was injected into the saved page is not included.
- WebGL 2 with hardware acceleration is required. On machines with very limited GPU memory the initial shader/texture preparation can lose the WebGL context; try enabling hardware acceleration / closing other GPU-heavy tabs, or a different browser or device.
- Original game code, artwork, models, textures and audio remain the property of their respective authors. Third-party notices included in `index.html` (Three.js MIT, QR Code Generator MIT) are preserved.
