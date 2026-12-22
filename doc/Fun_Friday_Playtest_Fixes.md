# Fun Friday Playtest Fixes

**Source:** `generated/Fun Friday-20261218_160551-Meeting Recording-game-feedback.md`
**Scope:** P0 (items 1-7) and P1 *Multiplayer flow and match understanding* (items 8-14).

| # | Feedback | What changed |
|---|---|---|
| 1 | Role / team confusion | A team-and-role badge (`TEAM B · STRIKER · Builds the tower`) is always on screen; the matchup screen says "YOU: TEAM B · STRIKER · BUILD THE TOWER"; the round recap and results name your team; the client's team always follows the server's player list. Strikers are called *builders* and Defenders *kickers* in Help and on the matchup cards. |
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

## Follow-up (2026-12-21 review, fixed 2026-12-22)

| # | Review comment | What changed |
|---|---|---|
| 1 | Removed player cannot rejoin with the same name | The room no longer keeps a ban list. Removal is leaving the room: the same name can join again. Two active players still cannot share a name.  |
| 2 | Waiting-lobby **Leave room** does nothing | The invisible lobby footer was laid over the button and took the clicks. The footer now ignores clicks except on Start. The button opens "Leave this lobby?" as intended. |
| 3 | Short kick weak on desktop; two mobile kick buttons | One KICK control everywhere. **Tap** (released within 0.3 s) = short, safe kick (the old NUDGE push; direction from the stick / keys, otherwise away from you). **Hold** = aim and charge the long kick. The NUDGE button is gone; N / Space still give the short kick. The label says what a tap and a hold do, a ring fills while a long kick charges and the long-kick preview only appears once you are holding. Desktop: a HUD button that kept keyboard focus no longer swallows Space / Enter / N. |
| 5 | Controls medium-sized and translucent | Stick 190 (was 210), buttons 148 / 132 (were 164 / 144); stick idle opacity .4, buttons .5 (pressed .9). A Defender's single KICK button takes the main button spot. |
| 4 | Configure tower-building time in minutes | The host sets the time the Strikers get to build the tower, i.e. the round clock: **1 to 5 minutes in steps of 0.5** (default 5). Shown as "N min" in Settings (home, lobby, in game). It applies to all three rounds of the next match; weather windows still count from the start of play. The per-stone placing time (0.5 / 1 / 2 s) is no longer offered in Settings; placing is a single tap. |
| 6 | Colour = role | **Strikers are always red, Defenders always blue**, in every round, in the arena, on the minimap, in the role badge, countdown, matchup cards and the round recap. Teams are now **Team A / Team B** (gold / teal in the lobby and on the final screen, where players are tinted in the team colour), so a colour never means two things. The matchup screen always shows Strikers on the left (red) and Defenders on the right (blue). |
| 7 | Remove-player dialog | Only the title, the player's name and **Cancel / Remove**. It is smaller (430 px wide instead of 620), with a red alert badge, and the name sits in a highlighted pill. |

Tests: `mechanics.mjs` (259), `nettest.mjs` (40), `feedback.mjs` (new checks for Leave room hit-testing, same-name rejoin, tap/hold KICK on phone and desktop, control size / opacity), `practice.mjs`, `camera.mjs`, `holdtest.mjs`, `touch.mjs`, `results.mjs`, `frisbees.mjs`, `menus.mjs`, `home.mjs`, `facetest.mjs`.

## Follow-up (2026-12-22, second pass)

| # | Review comment | What changed |
|---|---|---|
| 8 | Building time as − / + instead of a row of buttons | Settings shows **− [pips] +** for the tower building time (1 to 5 min, steps of 0.5); the gold badge shows the value ("2.5 MIN"). − is off at 1 min, + is off at 5 min. Same for the home, lobby and in-game Settings. |
| 9 | Game code without hyphen; ICE pre-filled | Codes are now `ICE1234`. The join field shows a fixed **ICE** and accepts only the four digits (letters, hyphens and extra digits are dropped, also when pasted). Shared links (`?code=ICE1234`) fill in the digits. The server still accepts the older `ICE-1234` form. |
| 10 | Settings looked like an app | Game-style Settings: gold frame, uppercase carved card titles, gold score badges, chunky buttons that press down, pips for the build time, icon tiles for the shortcuts. Sizes are unchanged, so it still fits small phones. |

## Follow-up (2026-12-22, third pass)

| # | Review comment | What changed |
|---|---|---|
| 11 | Single-player bots too strong | Solo bots now play at a human pace (`SOLO` table in `server/bots.js`): about 60% run speed, a 1-2.6 s pause after each stone and 1.5-3.5 s at the ring before placing, they notice only about 30% of incoming frisbees, and Defenders wait 3-5.5 s between kicks with aim error, partial lead and varying power. Bot-vs-bot test matches: tower built in about 65 s (was 17-25 s) with 7 freezes (was up to 44). |
| 12 | Teammate bot idle in Training | The helper now plays: Striker lesson - it fetches a stone two ahead and waits with it far on the left (steps 1-4 stay yours), then builds with you after the thaw lesson. Defender lesson - it kicks discs the learner is not standing at. |
| 13 | Code still `ICE-` on Create | Both the server and the screen now use `ICE1234`. The screen also strips the hyphen from whatever the server sends, so an old server that has not been restarted still shows `ICE1234`. |
| 14 | Remove (×) mark hides the player on a phone | On phones it is a small badge (about 18 px) in the corner of the slot with a larger invisible tap area. Desktop is unchanged. |
| 15 | Touch controls too small | Stick about 112 px and ACTION/KICK about 96 / 86 px on screen on every phone (before: 70-110 px, depending on the phone), and more see-through (idle stick 30%, buttons 36%). |
