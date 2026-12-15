# Seven Stone – Fix List (after the first one-shot build)

This list comes from reading the game code (`game/server/room.js`, `game/public/js/render.js`, `main.js`, `input.js`, `shared/constants.js`) and from your feedback.
Priority 1 is first. **No new images will be made.** We only use the images we already have.

## STATUS – items 1 to 9 are DONE (code changed, tested)

| # | What was done | How it was checked |
|---|---|---|
| 1 Exact stop | Your own player now moves on your own phone with the **same walking code as the server** (`shared/move.js`, `public/js/predict.js`). Input is sent at once (not on a timer). Every input has a number and the server tells the phone the last number it got, so the phone corrects itself without a visible jump. Server: `perMessageDeflate` off, `setNoDelay(true)`. Other players are drawn 70 ms in the past (was 90). | `tools/predtest.mjs` with a fake 120 ms network: **0.000 units of sliding** after you let go, in all 4 directions. The server and the phone end up less than 0.3 units apart (a tiny difference is not corrected while you stand still, so nothing slides; it melts away when you walk on). |
| 2 Kick aim | While KICK is held an **aim arrow is always shown** (from the local button, no waiting for the server). White when a frisbee can be kicked, red + "GET CLOSER TO A FRISBEE" when not. Close to a frisbee: dotted line, bounce mark, charge ring. A yellow ring marks the frisbee you can kick before you press (Strikers too). | Screenshots `tools/shot-kick.mjs`. |
| 3 Hold ACTION | The job is **locked** when the hold starts; after a job finishes or stops you must release and press again; place range now has a margin (start 2.55, keep 3.0, drawn ring 2.1); the server remembers a very short tap (`actLatch`, same for KICK). Button label says what it does, "NOTHING NEAR", or "TOWER IS CORRECT". `?dev` shows job and distance. | 5 new rule checks + `tools/holdtest.mjs` (real keyboard path, 7 checks). |
| 4 Among Us facing | The picture flips to the last left / right you walked; up / down keeps the facing; hysteresis stops flicker; small lean and squash when walking (no new pictures). | `tools/facetest.mjs`. |
| 5 Smaller players | Sprite 196 → 137 px; `PLAYER_R` 0.45 → 0.32; reach, kick reach, frisbee, carried stone, name tag, rings scaled the same. | Screenshots. |
| 6 Round time | 300 s; weather 100 / 90 / 30; time bonus 1 point per 4 s; HUD default 5:00; story document and README updated; tests updated. | `tools/mechanics.mjs`: 64 / 64. |
| 7 Big map | World 40 x 28 (was 18.4 x 15.1), 30 obstacles, camera follows you (stops near walls, with extra room below you), snow bank + pines + crystals outside the walls, floor made from the existing lake picture (mirror-tiled, drawn in perspective), sky moves slowly (parallax), **mini map** bottom centre (you, teammates, stones, frisbees; never the other team), **edge arrows** with distance. Speed 4.6 → 5.2, wind halved (the weather is now twice as long), 14 puddles (kept away from the tower), stones spread within 18 units of the tower. | Screenshots; 6 v 6 bot match; 60 fps in the same headless test as the old build. |
| 8 Medium | Input and locks are reset when play starts and when a round ends. New tests added. The Striker kick still has no aim line (only the yellow "can kick" ring): **decision still open**. | Rule checks. |
| 9 Hidden items | Controls are see-through (about 60%). A frisbee or stone under a control, the mini map, a bush, a rock or the tower gets a **pulsing ring and arrow drawn on top of the controls** (second canvas). A frisbee that stops shows a ring. The camera keeps you in the clear upper-middle of the screen. (The "do not spawn stones in the corners" rule was not needed.) | `tools/shot-hidden.mjs` screenshot. |

Also done from Part 2: **E1** (a drawing error can no longer freeze the screen; a picture that does not load is replaced by an empty one), **E2 (partly)** (half-size floor drawing, fewer glow effects, canvas scale max 1.5, dev fps counter), **E4** (wind halved), **E10** (puddles away from the tower), **E12** (bad address answers 400), **E13** (new tests), **E14** (documents).

Not done yet (not in items 1 to 9): **E3** (secret token for rejoin, rate limits), **E5** (very small Striker teams), **E6** sound button, **E7** Leave button, **E8** floating joystick, **E9** fullscreen / wake lock, **E11** (send each player only what is near), and the open decision about an aim line for the Striker kick.

**Balance note:** the numbers for the big map (world size, speed 5.2, 14 puddles, wind) are my first guess and have only been tried with bots. Please play-test and tell me what feels too slow, too big or too easy; every number is in `shared/constants.js`.

---

## Summary

| # | Priority | Problem | Work size |
|---|---|---|---|
| 1 | HIGH | The player slides a little after you lift your finger. We need an **exact stop**. | Medium |
| 2 | HIGH | The aim (dotted) line sometimes does not show when you hold Kick. | Small |
| 3 | HIGH | Holding ACTION sometimes does not work. | Medium |
| 4 | HIGH | Among Us style movement: any direction, left/right flip, facing changes. | Small–Medium |
| 5 | HIGH | Players are too big. Make them smaller. | Small |
| 6 | HIGH | Round time: 150 seconds → **5 minutes (300 seconds)**. | Small (scoring also changes) |
| 7 | HIGH | Bigger play area, camera follows the player, **mini map** at the bottom. | Big |
| 8 | MEDIUM | Small extra fixes. | Small |
| 9 | HIGH | **Frisbees and stones hide behind the controls** (joystick, Kick, Action) and behind bushes/rocks/tower. | Small (quick fix) + camera fix |
| E | – | **Extra fixes found by code review** (Part 2 below, 14 items). | Mixed |

---

## 1. Exact stop – the player slides after you lift your finger (HIGH)

**Cause (confirmed in code):** Right now only the **server** moves the player. When you release the button:
1. Your input goes to the server on a 33 ms timer (`main.js`).
2. The server stops the player, then the update (30 times per second) must travel back to your phone.
3. The screen draws the game **90 ms in the past** (`view()` in `main.js`).

Total delay is about 0.1–0.2 seconds. At speed 4.6 units per second, the player slides about **half a unit or more** (nearly one player width). A slow network makes it worse.

**Fix (the way online games normally do it):**
1. **Client-side prediction.** Move and stop your own player on your own phone/browser right away. When you release the button, the player stops in that same frame. Put the movement code in one shared function in the `shared/` folder (obstacles, circle rule, tower, puddle slow, carry slow) and use it on both server and client.
2. **Server correction.** Each input has a number. The server says "I accepted up to number N". If your position is far from the server's, the client corrects it slowly (no sudden jump).
3. Send input **immediately** when a button or joystick changes (do not wait for the timer). Send the stop immediately too.
4. Server settings: turn off `perMessageDeflate` and use `setNoDelay(true)` so small messages are not delayed.
5. Other players: reduce the drawing delay from 90 ms to about 60 ms.
6. The camera (item 7) must follow your **predicted** position. Otherwise the camera also slides.

**Test:** Mark a spot. Release the button there. The player must stop within **0.1 unit** of it, also with a 150 ms ping simulated.

---

## 2. Kick aim line sometimes does not show (HIGH)

**Cause (confirmed in code):** `aimInfo()` in `render.js` draws the line only if a frisbee is **within 1.5 units** (`KICK_REACH`) and is not moving when you press Kick. Otherwise it draws **nothing** – no ring and no message. The "holding" signal also comes from the server, so it arrives late.

**Fix:**
1. When Kick is held, **always** show an aim arrow in the direction the player is aiming.
2. Frisbee is close: dotted line + charge ring (as now). Frisbee is far: grey/red arrow and a small hint "Get closer".
3. Highlight the nearest frisbee with a ring as soon as you walk near it, before you press Kick.
4. Show the arrow immediately from local input (do not wait for the server). This works together with item 1.
5. Cut the aim line at the edge of the visible area (needed for the bigger map).

**Test:** Hold Kick near a frisbee and far from a frisbee. Something must show in both cases.

---

## 3. Holding ACTION sometimes does not work (HIGH)

**Causes found in code (`jobFor` / `updateActions` in `room.js`):**
- **The job changes while you hold.** The order is: thaw → place → take off → drop → pick up. If another job becomes first, the progress goes back to 0. Example: at the edge of the tower ring it flips between place and drop; a frozen friend nearby takes priority (thaw).
- **The stone is dropped instead of placed.** The real ring is 2.35 units, but the drawn gold ring is 2.1. If you press Action outside the real ring, the stone is dropped.
- **Place, then take off straight away.** After you place a wrong stone, if you keep holding the button, it becomes a take-off job and takes the stone back.
- **Take off works only when the tower is wrong.** When the tower is correct there is no label. That is the rule, but the player does not know why.
- **A quick tap can be lost.** The game checks the buttons only every 33 ms (`main.js`). A short tap, or a tap while the phone is busy drawing, can start and end between two checks, so the server never sees it. This looks like "Action did not work sometimes". Item 1 (send input immediately) fixes it; add a test for it.
- On phones, check on a real device whether a long press gets cancelled.

**Fix:**
1. **Lock the job** when the hold starts. It cannot change until you release or it finishes.
2. After one job finishes, the player must **release and press again** for the next job.
3. Make the place range match the drawn ring, with a small extra margin at the edge.
4. The button label always says what it will do: "PICK UP / DROP / HOLD 1s / TAKE OFF / THAW". If nothing is possible, show "Nothing near".
5. In `?dev` mode, show the current job and distance on screen (for debugging).

**Test:** Hold at the ring edge; place a stone next to a frozen friend; place a wrong stone while still holding the button.

---

## 4. Among Us style movement and facing (HIGH) – no new images

**Decision:** We want Among Us style: left/right flip and the player turning to face the move direction. No new images.

**How it works in Among Us:** The player moves in **any direction (360°)** – up, down, sideways, diagonal. The picture only flips **left or right**. We have the same pictures, so no new art is needed.

**Current problem:** The joystick already works in every direction. But `player()` in `render.js` flips the picture only if `|cos| > 0.2`. So when you move straight up or down, the player keeps the old side. Near the limit the flip can switch back and forth quickly (flicker). Keyboard gives only 8 directions.

**Fix (without new images):**
1. Flip = the **last left or right direction** you moved (Among Us style). While moving up/down the facing stays. Add **hysteresis** (flip only when the direction clearly changes) so it does not flicker.
2. To feel natural when moving up/down: a small lean/tilt of the picture (3–6°), a bob, a small squash. All done in code.
3. While aiming a kick: flip to the left/right of the aim direction, and the aim arrow (item 2) shows the full 360° direction.
4. Smooth turning. Slide along obstacles instead of sticking to them.

**Test:** Walk in all 8 directions and in circles with the joystick. No flicker, no sudden jumps.

---

## 5. Make players smaller (HIGH)

**Now:** `BASE_H = 196` px (`render.js`). Players take a big part of the screen, and with a bigger map they would look even bigger.

**Fix:**
- `BASE_H`: 196 → **about 130–140** (about 30% smaller; final value after play-test).
- Change the same ratio for: `PLAYER_R` (0.45 → about 0.32), `REACH`, `KICK_REACH`, carried stone size, name tag font, YOU marker, shield bubble, ice block, thaw/progress rings, stuck-frisbee ring.
- The hitbox must match what you see. Otherwise players say "it did not touch me but I froze".
- Touch buttons and the joystick keep their size.

---

## 6. Round time: 5 minutes (HIGH)

`ROUND_TIME: 150` → **300**. This cannot be changed alone. Also change:
- **Weather times:** `WARN_AT 50 → 100`, `WEATHER_START 45 → 90`, `WEATHER_END 15 → 30` (same proportion as before).
- **Time bonus:** `P_TIME_PER: 2` (+1 point per 2 seconds left) could give up to 150 points with 300 seconds. That is more than the stones (70), so the game becomes unfair. Change to `P_TIME_PER: 4`.
- **Rules document** (`Seven_Stone_Simple_Story.md`): change 150 s, "2:30", and "match about 8 minutes" (3 rounds will be about 15 minutes or more).
- Change the default "2:30" text in the HUD (`index.html`).
- Update and run the tests in `game/tools/mechanics.mjs`. The game code has no hard-coded 150; it is only in constants.

---

## 7. Bigger play area, camera follow, mini map (HIGH, big work)

**Now:** The whole arena (18.4 × 15.1 units) is always visible on one fixed screen. There is no camera, and the background is a single image.

**Plan:**
1. **Bigger world:** about 2× (`AX`, `AY_MIN/MAX` in constants). The tower stays in the centre, and the big circle keeps its size. Spread obstacles, frisbees, stones, puddles, and start positions over the bigger map.
2. **Camera follows the player.** Show only the area around the player (about 12–14 units wide; players are smaller after item 5). Add a camera offset in `proj()` in `render.js`. The camera stops at the map edge. The camera follows the predicted player position (item 1).
3. **Background – no new images.** Use the existing `arena-bg.jpg`:
   - The sky/aurora/mountain part at the top moves slowly with the camera (parallax).
   - The ice floor: crop the ice part of that image and **tile it with mirroring** (so no visible seam).
   - Map edge: draw a snow rim in code, and place the existing `pine.png`, `crystal.png`, bushes, and rocks along the edge.
   - If the repeat looks too obvious, we decide again later.
4. **Mini map – bottom centre (decided).** There is free space between the joystick and the buttons. About 280×170 px, semi-transparent, and it does not block touch.
   - **Shown:** me (YOU, yellow dot + camera box), teammates (in my team colour), loose stones, frisbees.
   - **Not shown:** opponents, never. The server will not send extra opponent information for the mini map.
   - A frozen teammate blinks with ❄️.
   - Only the map border and tower/big circle are drawn as faint fixed landmarks (not players). Without them players cannot find their way. If you do not want this, we remove it.
5. **Off-screen arrows:** small arrows at the screen edge for the tower, stones, frisbees, and frozen teammates (not for opponents).
6. **Network (later, optional):** send only what is near the player. This reduces traffic.
7. **Balance retune:** `KICK_MAX` (now a kick can travel about 32 units), `SPEED`, number of frisbees and stones, how they are spread.

**Test:** Walk around and find the tower and stones using the mini map and arrows. 60 fps on a phone. The camera stops at the edge. 6 vs 6 is smooth.

---

## 8. MEDIUM – small extras

- **Striker Kick:** Holding Kick shows no aim for a Striker; the kick happens right when pressed. Should we show an aim? (Decision needed.)
- **Input reset:** When the round/phase changes, old input can stay for up to 400 ms (resend time). Reset input when the phase changes.
- **Tests:** `game/tools/mechanics.mjs` plus new tests for: exact stop, kick aim, hold lock, time and score.

---

## 9. Frisbees and stones hide behind the controls (HIGH)

**Problem (your report):** When a frisbee stops near the bottom corners, the joystick or the Kick/Action buttons cover it, and you cannot find it.

**Cause (confirmed in code and measured):** The controls sit on top of the game screen (`#joystick` and `#btns` in `style.css`: joystick at x 62–280, y 598–816; Kick and Action at x 1176–1506, y 676–838). The arena floor is drawn behind them. I measured it: the controls cover about **12% of the whole floor** and about **23% of the floor outside the big circle**, which is exactly where frisbees and stones lie. Also:
- Kicked frisbees bounce into the corners, and **wind pushes loose stones and frisbees to the walls and corners** (`updateStones`, `stepFrisbee` in `room.js`).
- Stones can start anywhere outside the circle, including under the controls (`freeSpot`).
- A frisbee or stone can also be hidden **behind a bush, a rock, the tower, or another player**, because tall pictures are drawn in front of it (`render.js`).

**Fix:**
1. **Hidden-item marker (quick fix, do it early).** When a frisbee or a stone is under a control, or behind a bush/rock/tower, draw a bright pulsing ring and a small arrow for it on a layer **above** the controls. (Use a second canvas above the HUD, or draw the markers in a HUD overlay.) Only frisbees and stones, and only your own side's information (no opponents).
2. **Make the controls see-through.** About 50–60% opacity when not touched, full colour when pressed. Smaller buttons also help a little.
3. **Camera safe area (part of item 7).** The camera keeps your player in the clear upper-middle part of the screen and adds **extra empty space at the bottom** at the map edge, so you can always scroll a corner up out of the controls.
4. **Mini map and arrows** (item 7) already show frisbees and stones. Treat "under a control" the same as "off screen" for the arrows.
5. **Ping when a frisbee stops** in a hidden place: a short ring at its position when it comes to rest.
6. **Spawn rule (small):** do not place stones at the start in the corner areas covered by controls (only needed until the camera fix is done).

**Test:** Put a frisbee in each bottom corner and under each button. You must find it within about one second (marker, arrow, or mini map). With the camera, scroll it up into the clear area.

---

# Part 2 – Extra fixes found by code review

I read all of the game code. These are extra problems you did not mention. All 51 existing rule tests (`node tools/mechanics.mjs`) pass today, so the rules are in good shape. These are about robustness, mobile use, security, and balance.

## HIGH

**E1. One drawing error freezes the whole screen for ever.**
`frame()` in `main.js` draws first and asks for the next frame after that. If any drawing step throws an error (for example an image that failed to load: `loadAssets` ignores load errors), the loop stops and the screen is frozen until reload.
*Fix:* ask for the next frame first and wrap drawing in `try/catch`; show a small message if an image is missing; retry failed images.

**E2. Slow phones (performance risk).**
The canvas is drawn at up to 2× scale, and every frame it uses many glow/shadow effects (dashed circle with 120 points and glow, glows on frisbees, rings). Glow (`shadowBlur`) is slow on phones. This is a risk until measured.
*Fix:* add an on-screen FPS counter in `?dev`; limit the canvas scale (for example max 1.5×); draw the big circle and floor decorations once and reuse them; use fewer glows. Target: 60 fps on a mid-range phone with 12 players.

**E3. Anyone can take over a disconnected player, and game codes can be guessed (before public release).**
Rejoin uses only the name and the code (`index.js`, `join`). Anyone who knows the name and code can take that player's place. Codes are `ICE-` plus 4 digits (9,000 options), and there is no limit on wrong guesses, no limit on rooms created, and no limit on input messages.
*Fix:* give each player a secret token when they join and require it to come back; rate-limit join attempts, room creation, and input messages per connection; use longer codes (or add letters).

## MEDIUM

**E4. Wind pushes everything into corners.**
Cross wind moves loose stones and frisbees all the time, so they pile up at the walls and corners. This makes item 9 worse. *Fix:* reduce the wind push near walls, or stop pushing when an item touches a wall; keep stones away from the control corners (item 9).

**E5. Very small teams: one hit can end the round.**
Round ends with TOTAL FREEZE when all connected Strikers are frozen (`room.js`, `simulate`). With 1 Striker, a single frisbee hit ends the round at once and gives the Defenders +35 points. *Fix:* for teams of 1–2 Strikers, use a longer shield, a shorter freeze, or end the round only after a few seconds; decide the rule and update the rules document.

**E6. No sound on/off button.**
Sounds are generated in code and a mute function exists (`sfx.js`), but no button uses it. *Fix:* add a small speaker button in the menu and in the game.

**E7. No way to leave a running game.**
The pause button was removed (correct), but there is also no Leave button, so a player can only close the tab. *Fix:* add a small "Leave" in a corner menu with a confirm question (the game handles a player leaving).

**E8. Floating joystick.**
The joystick works only if the thumb starts exactly on the fixed base. *Fix:* let the player touch anywhere on the left half of the screen; the joystick appears under the thumb. It is easier to use and also hides less of the arena when it is not in use.

**E9. Fullscreen on phones.**
Browser bars take screen space. *Fix:* a "Fullscreen" button (and keep the screen awake with the Wake Lock API) so the phone does not dim during a game.

**E10. Puddles can appear in wrong places.**
Puddles are placed with a minimum distance of 0 from the tower (`updateWeather`), so one can appear on the tower or inside the big circle. *Fix:* keep puddles outside the tower ring, and spread them out.

**E11. The server sends everything to everybody.**
Every update contains all players, stones, and frisbees. A player who looks at the network data can see the opponents, even though the mini map hides them. *Fix:* later, with the big map, send each player only what is near them plus their teammates (the same "interest area" idea as item 7, point 6).

## LOW

**E12. A broken web address can raise an error.**
`decodeURIComponent` in `index.js` can throw on a bad address. It is caught at the end, but it should answer "400 Bad request" instead. Also add basic server logs (rooms created, players joined, errors) so problems can be found.

**E13. More automatic tests.**
The 51 rule checks are good. Add tests for: movement and stop, hidden-item markers, tap and hold on the buttons (including a very short tap), reconnect with token, and a drawing error not freezing the screen. Run `node tools/mechanics.mjs` and `node tools/selftest.mjs 3` after each change.

**E14. Mistakes in the rules document.**
After the changes (5 minutes, bonus, new map, mini map, Leave button, sound button), update `Seven_Stone_Simple_Story.md` and `game/README.md` so they match the game. The README also still describes the old numbers (150 s, 2 s per bonus point).

---

## Suggested order of work

1. **Item 6 – Round time and score.** Small, quick.
2. **Item 5 – Player size.** Small.
3. **Item 1 – Exact stop (prediction).** It is also the base for item 7.
4. **Item 9 quick fix** (hidden-item markers, see-through controls) and **E1** (drawing error freeze). Both are small and fix real pain now.
5. **Item 2 – Kick aim** and **Item 3 – Hold ACTION lock.**
6. **Item 4 – Facing/flip fix** (no new images).
7. **Item 7 – Bigger map, camera (with the safe area from item 9), mini map, arrows.** A separate milestone, after item 1 is done.
8. **Part 2 extras:** E2 (performance) and E3 (security) before real players use it; then E4–E11; then E12–E14.

## Decisions made

1. Among Us style left/right flip and facing change – **OK** (no new images).
2. Round time **300 s (5 minutes)**.
3. Mini map: **bottom centre**; only YOU, teammates, stones, and frisbees; **opponents must not show**.
4. **No new images** will be generated.
5. Controls hide frisbees: fix with markers above the controls, see-through controls, and a camera safe area; opponents are never shown in the markers.
6. Map about 2× bigger and players about 30% smaller – this is my suggestion; the final size is decided in play-test.
