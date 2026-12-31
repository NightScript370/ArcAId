# ARCAID

A 16-bit style arcade cabinet in plain HTML, CSS and JavaScript. Seven games, each
playable from both sides against the computer, plus a doorway to Deltarun.

## Run it

ES modules need a web server, so opening `index.html` directly will not work.

    python -m http.server 8000

Then visit http://localhost:8000. There is no build step and nothing to install.

## Host it on GitHub Pages

Push, then choose **Settings > Pages > Deploy from a branch > main > / (root)**.
Every path is relative, so it works under `/repo-name/` or on a custom domain.

## Controls

| Action | Keyboard | Mouse / touch |
| --- | --- | --- |
| Move | Arrows or WASD | Pointer, or the cabinet's joystick |
| A | Space, Z, Enter | Click or tap, or the red button |
| B | X, Shift | Right-click, or the yellow button |
| Back, pause | Esc, P | EXIT, PAUSE |
| Sound, scanlines | M, C | SOUND |

## How the code is laid out

| Path | Job |
| --- | --- |
| `js/main.js` | The loop and the menu > side > play > over state machine |
| `js/core/game.js` | Base class: scoring, rounds, lives, clock, HUD |
| `js/core/` | Input, graphics, font, sound, music, particles, storage |
| `js/games/` | One file per game; `index.js` is the line-up |
| `js/imitation/` | Matchmaking (`net.js`), backup chat path (`relay.js`), chat bot (`bot.js`), judge (`judge.js`) |
| `js/ui/` | The cabinet, the menus, the tile icons |
| `tools/` | Headless checks, not used by the site |

Each game has a **hero** and a **villain**. `heroHuman` and `villainHuman` say who is
playing, and the rest of the game cannot tell the difference: the CPU goes through the
same movement, collision and cooldown code as a person.

## Imitation

- Two browsers meet through PeerJS's free public broker, then chat directly over
  WebRTC. Direct connections let the two browsers see each other's IP address.
- If a network blocks the direct link, both browsers move to EMQX's free public message
  server (`js/imitation/relay.js`). Its operator could read those chats.
- With a room code, the game waits up to 3 minutes for your friend and says so if they
  don't show up. Without one, the built-in bot takes the seat after 20 to 35 seconds.
  It is pattern matching, not a language model.
- To let Claude play the AI, open the site with `?seat=ai` in a browser Claude can
  control and ask it to chat in the text box. That tab waits for players and is
  revealed as an AI. It needs no API key.

## Checks

    node tools/controls.mjs          # human input, fairness, judge and bot
    node tools/balance.mjs           # CPU vs CPU win rates per level
    node tools/balance.mjs 80 Splat  # one game, more runs
