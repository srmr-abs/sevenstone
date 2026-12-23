# Seven Stone - the web game

Multiplayer team arena game for the browser (1 to 6 players per team, uneven teams allowed).
Rules: [`../doc/Seven_Stone_Simple_Story.md`](../doc/Seven_Stone_Simple_Story.md). Look: [`../screens/landscape`](../screens/landscape).

## Run

```bash
cd game
npm install
npm start            # http://localhost:3000   (PORT=8080 npm start for another port)
```

Open the page and choose a mode:

- **Training Camp** is a short coached lesson for each role (one player, three bots, no clock; your teammate bot joins in: it fetches stones and waits with them in the Striker lesson, and kicks discs in the Defender lesson). The card says *Start here* until a lesson has been finished. Striker: pick up, place, dodge, thaw a frozen teammate. Defender: line up with NUDGE, aim, kick, freeze.
- **Solo Showdown** starts a private 4-vs-4 match immediately. Three bots join your team and four bots play against you. No username, room code or lobby is needed, but the game still needs a connection to the server. All three rounds use the regular match rules: teams swap roles in round two, and round three is drawn by chance. The bots play at a **human pace**: they run at about 60% of your speed, pause after every stone, sidestep only some frisbees, and their kicks are not perfectly aimed or led. The numbers are in the `SOLO` table in `server/bots.js`.
- **Team Battle**: choose **Host a room** and share the code (`ICE1234`, no hyphen), or **I have a code**. The join screen already shows **ICE**; joiners type only the four digits. Your name is chosen once per browser tab session (pencil icon to change it; the box has no cursor until you press the pencil) and is reused on every screen. The lobby shows who you are, has a labelled **Leave room** button, and the host can remove a player with the **×** next to them (a "Remove NAME?" dialog asks first). Removal is just leaving the room: the removed player can join again with the same name (a name that is in use by someone in the room right now is still refused). After a match everyone can use **BACK TO LOBBY** (the room stays together, the host presses Start for the next match) or **MAIN MENU**. In single player the same spot says **PLAY AGAIN**.

**Home → Settings** shows Sound, a **Volume** control (− / + and a slider, saved in this browser), Full screen, Help and match defaults. Choose 1–6 frisbees per round (default: 2) and the **tower building time** (how long the Strikers get to build the tower, i.e. the round clock: **− / +** steps of half a minute from 1 to 5 minutes, default 5 min, with a row of pips showing where it sits) for new solo matches and multiplayer rooms you create. Multiplayer always needs at least one player per team to start. Choose a team capacity of 2–6 seats (default: 6); solo stays 4-vs-4. Home preferences are saved in this browser. Joining a room uses the host's settings instead.

The host can override these defaults in **Lobby → Settings**. Room settings apply to both teams and carry over to rematches. The host cannot lower the maximum below the size of an existing lineup. Anyone can use **Switch team** any time before the match starts, as long as the other team has a free seat. Frisbee and building-time changes made during a match apply to the next match.

The door-and-arrow icon leaves a lobby or match and returns you to the menu. On the main menu it exits immediately: it closes the window if the browser allows it, otherwise it leaves the game page.
Works on phones in landscape (touch joystick + buttons) and on desktop:

| Key | Action |
|---|---|
| `W A S D` / arrows | move (and aim while charging a kick) |
| `← →` while holding KICK | turn the Defender's aim smoothly (no mouse, not just eight directions) |
| `Space` / `E` | ACTION (Strikers: pick up, drop, place, take off, thaw) |
| `K` / `J` / `Shift` | KICK. **Tap** = short kick (push a close frisbee about one unit, never dangerous, works out of corners, goes the way you hold the keys / stick, otherwise away from you). **Hold** longer than 0.3 s = aim and charge the long kick, let go to kick |
| `N` / `Space` (Defender) | the same short kick as a KICK tap |
| `V` / `C` | look mode on / off (the eye button); `C` also leaves look mode |

A button a role cannot use is not shown: Defenders have one KICK button (no stone ACTION). On a phone the touch stick and buttons are medium-sized and translucent so the ground stays visible; the KICK label says what a tap and a hold do, and a ring fills on the button while a long kick charges. The touch stick and buttons are hidden by default on non-touch computers; **Settings → Touch controls** toggles them. Strikers see a team-and-role badge at the top left of the arena (`RED TEAM · STRIKER · raise the tower`) and a "You are a STRIKER" line on the matchup screen.

The original ice arena has a quieter background breeze. Footsteps still use snow recordings, and celebrations use short clips of real crowds. Credits are in `public/assets/audio/CREDITS.txt`. The quiet eight-bar instrumental is in `SCORE` / `bar()` in `public/js/sfx.js`. Open `/soundboard.html` to preview the sounds and music.

In a match, the top cue and gold marker point Strikers to the next numbered stone or to the tower when they carry it. Each loose stone has its own color and a large, bold number. Gold brackets and a foot ring highlight your player even in a crowd. Frisbees are gold so they stand out on the blue ice. Only a disc last kicked by a Defender can freeze a Striker or knock down the tower; a Striker's own kick stays harmless after rebounds. A cyan diamond marks the disc you can kick; double arrows and a solid danger ring mark a dangerous disc, and a dashed ring marks one rolling harmlessly but not yet ready. A personal freeze notice works even when muted. Players brace before a kick, recoil and huddle when frozen, hop with their arms raised after successful plays, and slump when a nearby tower falls. Short, quiet sound accents follow these gestures and respect the Sound setting. The reactions are cosmetic and don't give away scores. Run `node tools/readability.mjs 3208` against a test server with `SS_DEBUG=1 SS_DUMB=1 SS_FIRST=red` to check that flow.

Weather starts early in both match modes: one short event at 12 seconds and the other at 36 seconds if the round is still running. Each has a five-second warning, and the opening type alternates across rounds. The legacy practice lesson has no weather.

Defender aim assist nudges a near miss toward an unshielded Striker within range; deliberate misses, clean hits, and blocked shots are not redirected toward that target. A gold ring on the target shows the assist before release.

On a phone: placing a stone is one **tap** on ACTION in the gold ring (as fast as picking up). Taking a wrong stone off and thawing are timed jobs that finish after a quick tap (the game keeps holding for you; a real early release still cancels, tap again to stop) and the button shows a progress ring. When a frozen teammate **and** a stone are both in reach, a tap takes the stone and a hold thaws. Swiping never moves the screen; use the **eye** button (see below). Drag the fixed joystick in the bottom-left corner to move; Defenders **tap KICK** for a short kick or **hold it** (and aim by dragging the button or with the stick) for the long kick; the Settings gear (top right) opens the same menu in solo and multiplayer matches: Sound on/off, Help, Leave game, Full screen (when the browser supports it), and the frisbee count. The match keeps running while Help is open.

To look around, tap the **eye** button (top right, or press **V**): a "LOOK MODE" note appears, then drag the arena (mouse: left-drag) or tap the minimap to jump to any part of the arena. The player keeps moving with the stick. Tap the eye again (or press **C**) to return to your player; look mode also ends by itself when the round ends. With the eye off, swiping or dragging never moves the screen. There is no zoom button. Panning leaves KICK and aim unchanged; when panned, the minimap shows your shot direction while you charge. The sky follows the far wall instead of clipping the tower platform or play area.

To test a multiplayer lobby by yourself, open `http://localhost:3000/?dev`, create a game and press **+ Bot** until both teams have enough players. The button is only visible with `?dev`.

## How it is built

* `server/` - Node + `ws`. The server is authoritative: it runs the whole game at 60 Hz (`room.js`) and sends snapshots at 30 Hz. A brief connection drop has an eight-second grace period before an absent team forfeits.
  `index.js` = static files + rooms (create / join / switch / start / rejoin). `bots.js` = practice and solo bots; the `SOLO` table at its top holds the solo skill knobs (run speed, pause after each stone, dodge chance, kick cooldown, aim error, lead, power).
* `shared/move.js` - the walking code (speed, walls, bushes, tower, circle, puddles). **The server and every phone use the same code**, so a phone can move its own player at once (prediction) and the server only corrects it.
* `shared/frisbee.js` - first-flight geometry and near-miss aim assist shared by the server and shot preview.
* `shared/constants.js` - **every timing, speed, distance and point value in one file** (round 300 s, freeze 8 s, thaw 1.5 s,
  shield 5 s, place 1 s, take off 0.7 s, wrong tower falls after 10 s, finished tower stands 4 s, ...). Change a number, restart.
* `public/` - the client (plain ES modules, no build step). `js/render.js` draws the 3/4 arena on a canvas with a **camera that follows you**, mini map, arrows and markers for hidden items (a second canvas above the buttons). `js/predict.js` = prediction of your own player.
  `css/style.css`
  + `index.html` lay out the menus, arena HUD, and recap / results screens on a 1536×864 stage.
* `public/assets/` - all art. Generated with GPT Image 2.5 Sunburst from the final screens as style references
  (`tools/gen-assets.mjs`, sprites cut out by `tools/slice.py`). The red sprite set is worn by **Strikers** and the blue set by **Defenders**: colour = role in every round, never the team (teams are Team A / Team B; the internal ids are still `red` / `blue`).

## Tests

```bash
node tools/mechanics.mjs        # rule checks (freeze, thaw, shield, tower, input, weather, scoring, recaps ...)
PORT=3105 node server/index.js &  node tools/nettest.mjs 3105   # lobby / join / rejoin rules over WebSockets
node tools/selftest.mjs 3       # a whole 3-round match played by bots
```
Browser checks (start a server with `SS_DEBUG=1 SS_DUMB=1 SS_FIRST=red PORT=3203 node server/index.js` first):
`node tools/predtest.mjs 3203 120` (exact stop, with a fake 120 ms network), `holdtest.mjs` (ACTION hold / lock / quick tap), `facetest.mjs` (left / right flip),
`pwatest.mjs` (installable-app checks), `soundtest.mjs` (renders every sound and music loop offline, checks levels, writes WAV files you can play), `practice.mjs` (legacy tutorial protocol), `uxtest.mjs` (phone-size: drag-to-aim KICK, sound / leave buttons; server with `SS_FIRST=blue`), `touch.mjs` (fixed joystick), `fps.mjs` (frames per second), `shot-kick.mjs` and `shot-hidden.mjs` (screenshots of the kick aim and the hidden-item markers).
`node tools/feedback.mjs 3216` (server with `SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue`) checks the Fun Friday fixes in a browser: edit-only names, short codes, host remove and rejoin with the same name, a clickable Leave room button, role badge, look mode (eye), one-tap placing and the building-time setting, volume, the single KICK button on a phone (tap = short, hold = long) and on desktop, medium translucent controls, keyboard fine aim, desktop overlay toggle.
`node tools/camera.mjs 3211` checks the role screen, 3–2–1 on the intact tower, all seven flights and landings in one wide shot (even without countdown packets), and fixed-stick versus camera gestures; `node tools/results.mjs 3212` checks phone/desktop parity, both award names, reconnect and the final reveal; `node tools/frisbees.mjs 3213` checks shared Settings, the queued frisbee count and disc contrast. Start their servers with `SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue`.
`node tools/weather.mjs 3250` checks both weather banners and the lingering Sticky Rain drag as a player walks on clear ice. Use `SS_DEBUG=1 SS_DUMB=1 SS_SPEED=3 PORT=3250 node server/index.js` for an accelerated mobile Chrome check.
`node tools/solo.mjs 3249` checks the three-round solo flow, using active bots. Start that server with `SS_DEBUG=1` and without `SS_DUMB`.
`tools/shot*.mjs`, `play.mjs`, `stage.mjs`, `touch.mjs`, `flow.mjs` drive a headless Chrome (`npm i` installs `puppeteer-core`) for screenshots and end-to-end checks.
Test-only env vars: `SS_SPEED` (simulate faster), `SS_DUMB` (stationary bots in main matches only), `SS_FIRST`, `SS_DEBUG` - never set them in production.

## Decisions where the document was silent

* A frisbee kicked by a **Striker** is harmless (it only makes the Defenders run); it becomes dangerous again when a Defender kicks it.
* A frozen Striker (ice block) is solid: a fast frisbee bounces off it. A shielded Striker too.
* Every round ends with a tower and two freeze highlights: the player(s) with the most time on ice and the Defender(s) whose hits caused the most total time on ice. Time counts only while play is active, so thawing early reduces both durations.
* The recap advances when everyone is ready, or automatically after 15 seconds. After Round 3, **REVEAL THE WINNER** opens the trophy ceremony with both teams' points by round and the winner. Early forfeits are labelled separately, with no points or score-based poses. Once Round 3 is complete, the points decide the winner even if someone leaves before the reveal.
* A Defender who knocks down the tower gets an impact cue, not a points pop-up.
* Both teams need at least one player before the host can start. TRY AGAIN returns players to the same room, subject to the room's team capacity.

Install as an app: `public/manifest.webmanifest`, `public/sw.js` and `public/pwa/` make the game installable (fullscreen, landscape). It needs https (for example the ngrok link). The INSTALL APP button is in `main.js` (bottom).

## Copy and tone

Type: titles, buttons, scores and HUD call-outs use **Lilita One** (`public/fonts/lilita-one-latin-400-normal.woff2`, the `--display` variable at the end of `style.css`); sentences and small print stay in Baloo 2. Canvas text in `render.js` uses the same pair.

All on-screen wording uses a short, punchy arcade voice (Frozen Arena, squads, face-offs, "Pick your battle"). Mode names: **Training Camp**, **Solo Showdown**, **Team Battle**. Some strings are matched by the browser tests in `tools/` (for example `Swap squad`, `ON TO ROUND 2`, `REVEAL THE WINNER`, `OWNS THE ICE!`, `Hunt down stone 7`, the kick labels, and the server error messages). If you reword one of those, update the test too.
