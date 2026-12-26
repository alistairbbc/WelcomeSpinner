# Prize Spinner

A digital prize wheel for BBC Big Welcome events. It runs as a static web page (GitHub Pages) or as a local Tauri desktop app.

## Controls

| Action | Control |
| --- | --- |
| Spin (hold up to 5 s to spin harder) | Space, Enter, joystick button 0, or click or tap the wheel |
| Recent wins | H |
| Settings | S |
| Sound on/off (off by default) | U |
| Full screen on/off | F |
| Show help and buttons | Any other key, joystick button, moving the mouse, or click or tap the background (click again to hide it) |
| Close history | Escape |

Prizes, colours and chance multipliers are set in the settings dialog. The chance of winning is exact: a prize wins with probability multiplier ÷ sum of all multipliers, however many segments it has. The spin is planned to stop on a randomly chosen segment of the winning prize. For looks only, each prize gets `1 + round(log2(multiplier / smallest multiplier))` wheel segments, capped at 120 in total. The joystick rumbles as the pointer passes each segment and on a win. Settings and the last 10 wins are saved in the browser's local storage.

## Develop

```sh
npm install
npm run dev      # local dev server
npm test         # run tests once
npm run build    # type check and build static files into dist/
```

## GitHub Pages

Push to `main`. `.github/workflows/pages.yml` builds and deploys `dist/`. In the repository settings, set Pages source to "GitHub Actions".

## Tauri desktop app

Requires Rust and the Tauri prerequisites for your OS (https://tauri.app/start/prerequisites/).

```sh
npx tauri icon path/to/square-logo.png   # one-off: generates src-tauri/icons
npm run tauri:dev
npm run tauri:build
```

The app starts full screen and packages the same `dist/` build.
