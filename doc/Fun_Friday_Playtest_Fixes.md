# Fun Friday Playtest Fixes

**Source:** `generated/Fun Friday-20261218_160551-Meeting Recording-game-feedback.md`
**Scope:** P0 (items 1-7) and P1 *Multiplayer flow and match understanding* (items 8-14).

| # | Feedback | What changed |
|---|---|---|
| 1 | Role / team confusion | A team-and-role badge (`BLUE TEAM · STRIKER · Builds the tower`) is always on screen; the matchup screen says "YOU: BLUE TEAM · STRIKER · BUILD THE TOWER"; the round recap and results name your team; the client's team always follows the server's player list. Strikers are called *builders* and Defenders *kickers* in Help and on the matchup cards. |
| 2 | Mobile movement and camera | Bigger, higher stick and buttons with a larger touch target. Camera swipes only start in the top 60% of a touch screen, so touching near the controls never moves the camera. A zoom button (and `Z`) offers normal / wide / wider, remembered between visits. |
| 3 | Short frisbee moves | New Defender **NUDGE** (button / `N`): pushes a close frisbee about one unit, harmless, in the stick direction (or away from you), so a disc can be steered along a wall and out of a corner. |
| 4 | Desktop without a mouse | `← →` while holding KICK turn the aim smoothly. Touch overlay is hidden by default on non-touch computers; Settings has a Touch controls toggle. Help and the key strip list the keys. |
| 5 | Unfreeze vs pick up | Frozen friend and stone both in reach: **tap** = stone (or drop), **hold** = thaw. The button label says so. |
| 6 | Hide unavailable action | The stone ACTION button is not shown to Defenders (they get NUDGE instead). |
| 7 | Hold-based actions | A quick tap starts place / take off / thaw and the game keeps holding; early real releases still cancel. Progress ring on the button, clearer labels, Help explains it. |
| 8 | Name entry and persistence | One name per tab session, reused on create, join and lobby; leaving a room no longer re-rolls it; the lobby says "Playing as NAME". |
| 9 | Edit-only username | Name boxes have no cursor and take no taps until the pencil is pressed. |
| 10 | Duplicate names | Already worked; the message is now friendlier ("That name is already taken in this room…"). |
| 11 | Lobby and room controls | Labelled **Leave room** button, Back on the created-room screen, entry screens moved up (Create game no longer sits at the bottom edge), codes accept `1234` / `ice 1234`, hint under the code box. |
| 12 | Host moderation | Host can remove a lobby player (× then Remove?). The player is told, and cannot rejoin with that name. |
| 13 | Match completion and replay | Results name your team, say whether you won, show who won each round, and offer PLAY AGAIN (host rematch now), BACK TO LOBBY and MAIN MENU. Rejoin retries while the server clears an old connection, failed rejoins explain why, and joining right after a finished match explains what to do. Scores stay sealed until round 3 as before, so per-round winners appear on the final reveal. |
| 14 | Training | Home has a **Training** card (marked *Start here* until finished): coached lessons for both roles, including NUDGE, thawing a frozen teammate and how frisbees bounce. |

Tests: `node tools/mechanics.mjs` (207 checks), `node tools/nettest.mjs <port>` (39 checks), `node tools/feedback.mjs <port>` and the existing browser checks listed in `game/README.md`.

## Round 2 (2026-12-21): follow-up fixes after testing

| # | Review comment | What changed |
|---|---|---|
| 1 | Role is visible but looks poor | New badge: team-coloured header, role icon (stone / frisbee), large role name, job line. No clipped text. |
| 2 | Screen moved only in the top part of the screen | Swiping never moves the screen. An **eye** button (top right, or `V`) turns look mode on: drag or tap the minimap to look around, tap the eye again to return. Zoom button and `Z` removed; Recenter replaced by the eye. |
| 3 | NUDGE not working properly on mobile | Could not reproduce a failure in an emulated phone. Added a caption, a glow when a disc is in reach, a longer reach (2.4) and push (about 1.3 units), a dust puff and a "NO FRISBEE CLOSE" message for an empty tap. **Needs a real-phone check.** |
| 7 | Placing slower than picking up | Placing a stone is one tap. Taking a wrong stone off stays timed. |
| 11 | PLAY AGAIN and BACK TO LOBBY did the same | Multiplayer has one button, BACK TO LOBBY; the host's rematch button and the server `rematch` message were removed. Solo keeps PLAY AGAIN. |
| 12 | Remove (×) did nothing | Bigger button, a "Remove NAME?" dialog with Cancel / Remove, and the lobby is no longer rebuilt every second while nothing changed. Could not reproduce a hard failure earlier, so **needs a real-phone check**. |
| 16 | Tower building time and volume in Settings | Host setting: Instant (default), 0.5 s, 1 s, 2 s per stone; applies from the next match. Volume: − / + and a slider, saved in the browser. |

Tests: `node tools/mechanics.mjs` (236 checks), `node tools/nettest.mjs <port>` (39), `node tools/feedback.mjs <port>`, `camera.mjs`, `holdtest.mjs` (now sets a 1 s building time) and the other browser suites. Known failures that also fail on the earlier code: the gear check in `uxtest.mjs`, `weather.mjs` and the reload check in `flow.mjs`.
