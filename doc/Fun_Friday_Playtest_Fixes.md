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
