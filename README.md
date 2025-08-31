# TOBYTRONIC -- Universal Game Shell

A modular HTML5/JavaScript engine for retro-inspired browser games.\
Goal: **Develop once -- drop any game into `game.js`.**

------------------------------------------------------------------------

## Features

-   **Preloader** (asset loading, user gesture for audio unlock)
-   **Audio system** (music/SFX, fade in/out, tab pause handling)
-   **Router & States** (Intro, Menu, Game, Highscore, Options)
-   **Intro screen** (fullscreen background + bottom ticker)
-   **Menu system** (logo, navigation via Keyboard/Gamepad/Touch)
-   **Input system** (action map: move/fire/back, unified
    KB/Gamepad/Touch)
-   **Storage wrapper** (localStorage with fallback, versioned
    namespace)
-   **Highscore module** (Top-10, persistence, styled menu integration)
-   **Options module** (volume/mute, reset, optional input rebinding)
-   **Game-Dummy** (movable square to test input system)

------------------------------------------------------------------------

## Project structure

    assets/
    │   ├── audio/       # intro.mp3, fx.wav …
    │   ├── graphics/    # intro.png, logo.png …
    │   ├── fonts/
    │   └── data/        # manifest.json
    src/
    │   ├── preloader.js
    │   ├── audio.js
    │   ├── router.js
    │   ├── intro.js
    │   ├── menu.js
    │   ├── highscore.js
    │   ├── options.js
    │   ├── storage.js
    │   ├── input.js
    │   ├── gameplay/
    │   │    └── game.js      # where the actual game lives
    │   └── utils/
    │        ├── logger.js
    │        ├── device.js
    │        └── time.js
    index.html

------------------------------------------------------------------------

## Workflow

1.  **Use the templates**: Engine stays fixed, new project = just swap
    `game.js`.
2.  **Intro/Preloader/Menu** remain unchanged → consistent look & feel.
3.  **Input.js** exposes `Input.on('moveUp', cb)` etc. → cross-platform
    abstraction.
4.  **Highscore & Options** are globally available → plug & play.

------------------------------------------------------------------------

## Policies

-   Music runs in Intro & Menu, stops in Game, restarts when returning
    to Menu.
-   All Router states have `show()`/`hide()` with proper cleanup.
-   Input with edge-detection for Gamepad, keydown/keyup for Keyboard,
    Touch for Mobile.
-   Storage through `Storage.*` -- robust against disabled localStorage.

------------------------------------------------------------------------

## Quickstart

-   Run a local server (e.g. `python3 -m http.server`).
-   Open `http://localhost:8000` in your browser.
-   With the dummy game (`game.js`), test input & navigation.
-   For your own games: replace or extend `game.js`.

------------------------------------------------------------------------

## License / Credits

(c) 2025 TOBYTRONIC\
    Engine developed for retro arcade remakes and original games.
