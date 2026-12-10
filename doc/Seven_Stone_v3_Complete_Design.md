# Seven Stone — Complete Design (v3)

**Purpose:** One self-contained document. It merges the original design and the v2 updates, and adds the new decisions that answer the senior's questions (small ball, tower breaking, collaboration, "freeze the opponent", fun, who will play).
**Status:** Design reasoning only, not playtested. Every number marked **[tunable]** is a starting value to adjust after playtests.
**Platform:** Browser game, top-down 2D, desktop + mobile, online team play (3v3, also 2v2).

> **தமிழ்ல எப்படி பயன்படுத்தறது:** Section 0 + Section 2 + Section 18 (Q&A) படிச்சா senior-கிட்ட பேசலாம். மத்த sections அவர் "எப்படி?" ன்னு விவரம் கேட்டா பதில் சொல்றதுக்கு. ஒவ்வொரு முக்கியமான section-லயும் **"தமிழ்ல"** ன்னு ஒரு சின்ன விளக்கம் இருக்கு.

---

## 0. The 60-second pitch

**Seven Stone** is the street game everyone in India knows (Lagori / Pitthu), made into a 5-minute online team game.

- Team **Strikers** has a scattered pile of 7 stones and must **rebuild the tower** before time runs out.
- Team **Defenders** throw a ball to **freeze** Strikers and to knock the top stone off the tower.
- Strikers can **thaw** frozen teammates, so the team has to decide every few seconds: *"Do I keep building, or do I save my friend?"*
- Defenders win by **freezing all Strikers at the same moment** (Total Freeze), which needs real teamwork.
- Both teams play both roles. Total match time is about **5 minutes**.

**Why it is simple to build:** the tower is just a number (0–7), the ball is a straight line, a hit is a timer. There is no real physics engine.
**Why it is still fun:** every useful action (stacking, thawing, picking a stone) makes you stand still, and standing still is when you get hit. Risk and reward are in every second.

**தமிழ்ல:** Strikers = tower-ஐ திரும்ப கட்டறவங்க. Defenders = ball எறிஞ்சு Strikers-ஐ *freeze* பண்றவங்க. Freeze ஆன friend-ஐ teammate *thaw* பண்ணலாம். எல்லாரையும் ஒரே நேரத்துல freeze பண்ணா Defenders ஜெயிப்பாங்க. Tower ஒரு *number* தான், அதனால implement பண்றது easy.

---

## 1. The senior's four concerns, in one table

| Senior's question | Short answer | Section |
|---|---|---|
| Will everyone play this? | Known game, 5-minute matches, one-link join, no signup, 30-second tutorial, bots fill empty slots. We will *measure* it in a playtest, not assume it. | 12, 17 |
| The ball is small. How will it knock the tower? | The ball *looks* small but its hit area is bigger, the tower's hit area is much bigger than its drawing, there is an aim line and light aim assist. Numbers are in Section 4.3. | 4, 5 |
| How do players collaborate if passing a small ball does not work? | We drop ball-passing. Collaboration comes from **Thaw** (rescue), **two-builder stacking**, **body-cover**, **Total Freeze**, and a one-key **Handoff** (touch-based, no aiming). | 6, 7 |
| Freeze the opponent instead | **Adopted as the core mechanic.** It replaces lives, respawn and hit immunity, so the game gets simpler *and* more team-based. | 6 |

---

## 2. What changed from the earlier documents

| Area | Original / v2 | v3 | Why |
|---|---|---|---|
| Hit result | Lose a life, respawn, immunity | **Freeze 5 s**, teammate can thaw | Senior's idea; removes lives, respawn and elimination code; creates rescue gameplay |
| Life pickup | Restores a life | **Removed** | No lives anymore |
| Shield pickup | Blocks one hit | Kept, blocks one freeze | Still useful |
| Ball passing | Defenders pass the ball | **Replaced** by touch-based Handoff + Total Freeze | Small-ball pass is unreliable, senior rejected it |
| Opening strike | Original: 3 attempts. v2: removed | **One throw by the Striker captain** at the tower, hit = stones scatter *near*, miss = *far* | v2 was right that fixed scatter made the throw cosmetic. Now the throw changes the scatter, so it matters, and it keeps the famous Seven Stone moment. *(P1; P0 fallback: always "near")* |
| Out-of-bounds balls | Return after a delay | Arena has walls; ball stops where it lands | Fewer rules; no ball ever leaves the screen |
| Defender area | Not stated | Defenders **cannot enter the tower guard circle** | Like the throw-line in the real game; stops tower-camping |
| Carrying a stone | No effect | Carrier moves a little slower | Makes carrying a decision |
| Stacking | Instant | Hold 1 s (0.6 s with a teammate) | Creates exposure and a teamwork reward |
| Timer | 150 s → v2: T = 120 s | T = 120 s **[tunable]** | Same as v2 |
| Scores hidden, tie-break, 2v2, bots, room code | v2 | Kept as in v2 | — |

---

## 3. Match format

- **3v3** (MVP). **2v2** with one ball for small groups.
- Two rounds. A server-side coin **toss** decides who strikes first. In round two the roles swap.
- Both teams get the **same** arena, stone patterns, pickup schedule and hurdle schedule in both rounds.
- Scores are **hidden** until round two ends (the second team must not know what to beat). Between rounds the screen only says "Round complete".

Typical timing:

| Step | Time |
|---|---|
| Team-ready countdown | 5 s |
| Opening throw | up to 10 s |
| Rebuild | up to 120 s (T) |
| Round-complete screen | 5 s |
| **One round** | **≤ 140 s** |
| **Whole match (2 rounds)** | **≤ ~4 min 40 s**, usually about 4 min |

**தமிழ்ல:** முழு match-ம் 5 நிமிஷத்துக்குள்ள முடியும். அதனால "எல்லாரும் விளையாடுவாங்களா?" ன்னு கேட்டா — நீளமான game இல்ல, ஒரு தடவை முயற்சி பண்ணிப் பாக்க தயங்க வேண்டியதில்ல.

---

## 4. The ball and "valid" physics

### 4.1 Rule: simple physics that still feels believable
We keep only the physics a player can *feel and predict*. Everything else is a number.

| Real-world idea | What we do | Why it is "valid enough" |
|---|---|---|
| Thrown ball flies | Straight line, fixed speed, limited range | Players can predict it; the aim line shows it |
| Ball hits what is in the way | Stops at the **first** thing it touches (player, frozen player, tower, wall) | Body-blocking and "cover" work naturally |
| Ball falls and lies on the ground | Ball drops **where it stopped** and stays there until a Defender picks it up | Defenders must run and fetch, so they move and spread out |
| Heavy load slows you | Carrying a stone: speed 220 → 180 | Carry decisions matter |
| Mud | Speed × 0.5 inside the patch | Visible, easy to understand |
| Wind pushes the ball | Ball drifts sideways a fixed amount over its range | Visible arrow, same result on every screen |
| Tower falls | A hit removes the top stone and plays a collapse animation | The animation is cosmetic, the result is a number |

No gravity, no bouncing, no rotation, no real collision solver. (After landing, the ball slides a short distance, about 30 units, as a visual effect only.)

**தமிழ்ல:** Top-down game-ல உயரம் இல்ல, அதனால ball வளைஞ்சு போகாது, நேரா தான் போகும். வழியில எது முதல்ல தட்டுதோ அதுல நிக்கும். இதுவே போதும் — யாருக்கும் "இது fake"ன்னு தோணாது.

### 4.2 Ball ownership
- Only **Defenders** can pick up and throw balls. Strikers cannot touch them.
- Defenders pick a ball up by **walking over it**. One ball per Defender.
- 3v3: **2 balls**, 3 Defenders. So there is always one Defender fetching or supporting. 2v2: **1 ball**, 2 Defenders.
- A ball that stops **inside the guard circle** (where Defenders cannot go) returns to its spawn point after 3 s.
- Balls spawn at two fixed points on the left and right edges.

### 4.3 Making a small ball usable (the senior's question)
The key idea: **the ball is drawn small, but the game uses bigger hit areas.** This is standard in games. Players only see the drawing; they feel "I hit it."

| Item | Drawn size | Hit size **[tunable]** |
|---|---|---|
| Ball | radius 10 | radius **16** |
| Player | radius 20 | radius 20 |
| Tower | radius 28 | radius **50** |

What the Defender actually needs to hit:
- **Tower:** target half-width = 50 + 16 = 66 units. From 400 units away that is about **±9°** of aiming error allowed (about **±15°** with aim assist).
- **Player:** 20 + 16 = 36 units. Harder, because the player moves, and that is intentional.

Helpers:
1. **Aim line** while holding the throw button (mouse hold on desktop, finger drag on mobile). It shows the ball's path and where it will stop.
2. **Light aim assist:** if the aim line passes within 40 units of a Striker's *current* position or of the tower, the throw turns up to **6°** toward it **[tunable]**. No leading of moving targets, so skill still counts.
3. **Ball speed 700 units/s, range 450 units** (flight time about 0.64 s) **[tunable]**.

Honest note for the senior: *the real Lagori also uses a small ball and a small tower, and the thrower gets several tries.* We compensate with hit areas and an aim line instead of extra attempts.

### 4.4 Throw rules
- Throw when holding a ball. After the throw the Defender has no ball and must fetch one.
- No separate cooldown is needed. Fetching the ball *is* the cooldown. (It also stops one player from firing forever.)
- Defenders cannot throw during the opening throw phase.

---

## 5. The tower

- The tower is **a count from 0 to 7**. The collapse is only an animation. This guarantees every browser shows the same result and avoids sync bugs.
- **Defender hit on tower:** count −1 (the top stone). That stone appears at a **fixed, reachable spot** next to the tower.
- **Hurdles never remove tower stones.**
- **Tower complete:** 7 stones stacked and the count stays 7 for **3 seconds**. A Defender hit during those 3 seconds resets it.

### 5.1 How the tower breaks, in two places
1. **At the start (opening throw):** The Striker captain gets **one throw** from the throw line (350 units from the tower) within 10 s. Defenders cannot throw yet.
   - **Hit** → stones scatter in a **near** pattern (radius about 160 around the tower).
   - **Miss or no throw** → stones scatter in a **far** pattern (radius about 300).
   - Both patterns are fixed and fully reachable. The only difference is walking distance, so a miss costs time, not the round.
   - *(P1. If time is short in the first build, always use "near".)*
2. **During the round (Defenders):** each ball hit on the tower removes one stone. The tower is protected because the Striker who stands in the line of fire is the one who gets frozen, not the tower.

### 5.2 Stacking
- A Striker carrying a stone goes into the **guard circle** (radius 100 around the tower) and **holds the action key for 1.0 s** to stack it.
- If a second Striker is also stacking in the circle, **both** take **0.6 s** (team bonus).
- At most **two Strikers** may be inside the guard circle at once. Frozen Strikers do not count toward the limit.
- During the **first 8 s** Strikers cannot enter the guard circle. They collect stones while Defenders spread out and fetch balls.
- If a Striker is frozen while stacking, the stone they carry drops where they stand.

---

## 6. Freeze and Thaw (the core mechanic)

### 6.1 Rules
| Rule | Value **[tunable]** |
|---|---|
| A ball hit on a Striker freezes them | 5 s |
| Frozen player | Cannot move or act. Drops any stone they carry. Stays solid, so balls stop at them and do nothing |
| **Auto-thaw** | After 5 s |
| **Teammate thaw** | A teammate within 60 units holds the action key for 1.5 s |
| After thaw | 2 s of **thaw immunity**: ball hits are blocked (the ball stops at the player) but do no freeze |
| Shield pickup | Next hit is blocked, shield consumed |

Immunity and shield **only prevent the freeze**. The player still blocks the ball. Nobody is transparent to a ball.

### 6.2 Total Freeze
If **all Strikers are frozen at the same moment**, the round ends. The Striker score is the standing stones (10 points each, up to 60). It cannot trigger in the first **15 s** of a round **[tunable]**.

Why it works:
- Auto-thaw is 5 s and a thawed Striker is immune for 2 s, so Defenders cannot chain-freeze one player forever.
- To freeze 3 Strikers inside 5 s with only 2 balls, Defenders must coordinate: hit A, hit B, then run to grab the ball that dropped near A or B and hit C.
- Strikers must avoid bunching up, spread out risk, and thaw quickly.

### 6.3 Why freeze is better than lives
- No respawn, no life counters, no "out for 8 seconds" waiting. Nobody is eliminated and nobody sits idle for long.
- A hit is clear and visible (ice effect), so players understand "why" it happened.
- The system has one new state (`frozen`) instead of lives, respawn, respawn protection and hit immunity.

**தமிழ்ல:** Hit ஆனா ஆளு 5 நிமிஷம் இல்ல, 5 *வினாடி* உறைஞ்சு நிக்கும். Friend வந்து தொட்டு 1.5 வினாடி நின்னா விடுவிக்கலாம். ஆனா விடுவிக்கப் போறவரும் அப்போ நின்னுட்டு இருப்பார், அதனால அவரும் hit ஆகலாம். இந்த risk தான் game-ஐ fun ஆக்குது. மூணு பேரையும் ஒரே நேரத்துல freeze பண்ணா Defenders ஜெயிப்பாங்க.

---

## 7. Collaboration design (what teamwork actually means here)

Collaboration must be (a) simple to code and (b) give a real reason to cooperate.

### Strikers
| Teamwork action | Reason to do it | Code effort |
|---|---|---|
| **Thaw** a frozen teammate | A frozen teammate cannot build, and Total Freeze is a threat | Low (proximity + timer) |
| **Two-builder stacking** | 0.6 s instead of 1.0 s per stone each | Low |
| **Body-cover** | Stand in the line between a Defender and the tower or a builder, so the ball hits you instead | None (comes from "first object it hits") |
| **Ice-block cover** | A frozen teammate still blocks balls, so use it as a wall | None |
| **Spread out** | Bunched Strikers are easy to Total Freeze | None |
| **Pings:** "Ball", "Tower", "Need help" | No voice chat needed | Low |

### Defenders
| Teamwork action | Reason to do it | Code effort |
|---|---|---|
| **Total Freeze** attempt | Instant round win | None (just a count check) |
| **Pincer:** attack from two sides | A Striker cannot dodge both lines | None |
| **Handoff** (one key near a teammate gives them your ball) | The Defender nearest to a Striker should be the one with the ball | Low. *(P1)* |
| **Fetcher role:** a Defender without a ball picks up dropped balls and hands them off | The third Defender is never idle | Low |
| **Pings** | Same ping set | Low |

**Handoff is not a pass.** There is no aiming and no flying ball. You press a key within 150 units of a teammate and the ball switches owner instantly. It answers the senior's objection (passing a small ball is unreliable) and still gives Defenders a team action.

**Suggested natural roles** (not locked, only hints in the tutorial):
- Strikers: **Runner** (collect stones), **Builder** (stack), **Guard** (cover and thaw).
- Defenders: **Shooter**, **Fetcher**, **Hunter** (chases Strikers away from the tower).

---

## 8. Round timeline (second by second, T = 120 s)

| Time | What happens | Purpose |
|---|---|---|
| −5 to 0 | Countdown. Strikers at the bottom edge, Defenders at the top edge | Everyone ready |
| 0 to 10 | **Opening throw** by the Striker captain. Defenders cannot throw | Signature moment, sets near/far scatter |
| 0 (rebuild clock starts) | Stones scatter. Timer shows 120 | — |
| 0–8 | Strikers cannot enter the guard circle. They collect stones. Defenders spread out and grab balls | Fair start |
| 8–15 | Stacking begins. Total Freeze is not active yet | Early game is learning and positioning |
| 15–35 | First pressure. Defenders look for the first freeze. Strikers learn who is exposed | Rising tension |
| 25 | Announcement: shield pickup #1 in 5 s | Planning |
| 30 | **Shield pickup #1** appears at a neutral spot | Risk: leaving the build |
| 35 | **Hurdle 1 warning** (5 s) | Everyone adapts |
| 40–50 | **Hurdle 1 active** (10 s) | Variety |
| 50–75 | Mid-game. Total Freeze threats, thaw rescues, tower hits | The heart of the game |
| 70 | Announcement: shield #2 | — |
| 75 | **Shield pickup #2** | — |
| 80 | **Hurdle 2 warning** | — |
| 85–95 | **Hurdle 2 active** | — |
| 100–120 | **Final stretch.** Timer turns red, music speeds up, HUD says "20 seconds" | Peak tension, a comeback is still possible |
| Any time | 7 stones for 3 s → round ends, **or** Total Freeze → round ends | Win conditions |
| 120 | Time up. Score by standing stones | — |

### Example round (to tell the story to the senior)
1. Team Red (Strikers) captain hits the tower in the opening throw. Stones scatter near.
2. 0–8 s: Red runners grab stones, Blue Defenders spread out and take both balls.
3. 12 s: Red builder reaches the circle and starts stacking. Blue's shooter throws and freezes the builder. The stone drops.
4. A Red guard runs in to thaw (1.5 s). A second ball freezes the guard while thawing. Now two are frozen, one is free. Blue's fetcher is already running to the dropped ball.
5. Red's last runner ducks behind a frozen teammate (ice-block cover), then stacks with the thawed builder. Two builders stack fast.
6. 45 s: Night Mode. Distant opponents are dim. Blue Defenders have to get closer, which puts them near Red's guard.
7. 90 s: Red has 6 stones. Crosswind starts. Blue's throws drift, the tower survives. Red stacks the 7th, stands for 3 s, wins the round with time left.

---

## 9. Pickups and hurdles

### 9.1 Pickups
- Only **Shield** (Striker-only): blocks the next freeze. Two per round at fixed neutral spots and fixed times (30 s and 75 s), announced 5 s before.
- Same locations and times in both rounds. A Striker who goes to a pickup leaves the stones and the tower, so shields have a cost.
- *Optional later (P2):* a Defender pickup such as "instant extra ball". Do not add it before playtests show Defenders feel they have no tools.

### 9.2 Hurdles
Each hurdle has a **5-second warning**, lasts **10 s**, and runs at **40 s and 85 s**. Which hurdle comes is chosen by the server using a match seed, and the **same schedule is used in both rounds**. They never remove stones or destroy a tower.

| Hurdle | Effect | Who it affects most | Build priority |
|---|---|---|---|
| **Mud** | A round patch (radius 110) on the route between the stones and the tower. All players are ×0.5 speed inside it | Strikers' movement | P0 (easiest) |
| **Crosswind** | Ball drifts sideways about 60 units over its full range, in a shown direction. Arrow and strength on screen for the warning and the full duration. The aim line does not show the drift | Defenders' aim | P1 |
| **Night Mode** | Teammates always clearly visible, opponents and balls within 250 units clear, far opponents dim to 30% **[tunable]**. A minimum-visibility floor so nothing is invisible | Defenders' aim | P1 |

**Fairness (as corrected in v2):** hurdles do **not** affect both roles equally in one round. Balance comes from using the same schedule in both role-swapped rounds. During playtests, record which hurdle helps which role.

---

## 10. Scoring

Each team's Striker score is 0–100. The Defender score is **100 − the opposing Striker score**.

- **Incomplete tower:** 10 points per stacked stone when time ends, maximum 60.
- **Completed tower:** `70 + 30 × (seconds remaining ÷ T)`.
- **Total Freeze:** treated as incomplete (10 per standing stone).
- **Match total for Team A** = A's Striker score + (100 − B's Striker score). Higher total wins. Maximum 200.
- **Hits give no points by themselves.** This stops "farming" one player. Defenders earn by lowering the opponent's Striker score.

**Tie-break (v2):** (1) higher total, (2) more completed towers, (3) faster completed tower, (4) draw.

**Hidden scores:** nothing is shown (no HUD, chat or scoreboard) until both rounds are over.

**தமிழ்ல:** Strikers நல்லா கட்டினா 70–100. கட்ட முடியலன்னா ஒரு stone-க்கு 10. Defenders-க்கு தனி score இல்ல — "எதிரி score குறைவா இருந்தா எனக்கு அதிகம்" (100 − எதிரி score). அதனால தடுக்கறதும் மதிப்பு உள்ளது.

---

## 11. Making it fun and engaging

### 11.1 What makes each second interesting
- **Risk and reward:** stacking, thawing and picking up a shield all force you to stand still or leave your post.
- **Skill:** aiming at moving targets, timing a thaw, choosing where to stand.
- **Teamwork:** thaw, two-builder stacking, cover, Total Freeze.
- **Comebacks:** a round is never decided until the end. A late thaw, a last stone or a Total Freeze can flip it. Only the last 20 s have the "final stretch" pressure.
- **Variety:** two different hurdles per round, shield pickups, near/far scatter.
- **Short sessions:** about 5 minutes, then a natural "rematch with swapped sides" button.

### 11.2 Feedback ("game feel") list. Cheap and powerful
- Ball hit: short screen shake, sound, ice-crystal effect on the player.
- Thaw: "THAWED by <name>!" pop-up and a warm glow.
- Tower hit: stone pops off, dust, a clear "−1" sign.
- Shield break: bubble pop sound.
- Last 20 s: red timer, faster music.
- Total Freeze: freeze-frame, big text "TOTAL FREEZE".
- 7th stone: a 3-second ring fills around the tower. Everyone can see the final moment.
- **End screen awards:** "Most thaws", "Most freezes", "Most stones stacked", "Best save". Players love these and they cost almost nothing (a few counters).

### 11.3 Making "why did that happen?" obvious
- Every freeze shows who threw it (name above the ball).
- A short kill-feed style log: "Priya froze Arun", "Ravi thawed Arun", "Tower −1".
- The aim line and ball always show where the ball stopped.

---

## 12. "Will everyone play?" Onboarding and access

| Barrier | Our answer |
|---|---|
| Needs install or signup | Browser only. Open a link, enter a name |
| Takes too long to start | Private rooms with a code. 2v2 for small groups. Bots fill empty or disconnected slots |
| Hard to learn | 30-second interactive tutorial: move, pick up, throw, thaw. On-screen hint text during the first match |
| Controls | Desktop: WASD/arrow keys to move, mouse to aim and click to throw, one key for action. Mobile: left-thumb joystick, right-thumb drag-to-aim and release to throw, one action button |
| Short attention span | Match is about 5 minutes |
| Only fast players enjoy it | Aim assist, big hit areas, freeze (not elimination). Nobody is out of the game |
| Familiarity | Everyone knows the street game |
| Colour-blind players | Teams differ by **shape and colour**, not colour alone |

Honest note: we **cannot promise** everybody will play. We can make it easy to start and measure it (Section 17).

---

## 13. Fairness and edge cases

| Situation | Rule |
|---|---|
| Strikers hide near the tower | Only 2 may be inside the guard circle, and standing stones are what score. Hiding scores nothing |
| Defenders camp next to the tower | They cannot enter the guard circle |
| Chain-freezing one Striker | Thaw immunity (2 s) and auto-thaw (5 s) |
| Ball lands where nobody can reach it (inside the guard circle) | Returns to its spawn point after 3 s |
| Carrier is frozen | The stone drops at that spot. Any Striker can pick it up |
| Tower loses a stone to a hit | The stone appears at a fixed reachable spot next to the tower |
| Striker stands in front of the tower | They take the freeze, not the tower. Immunity or shield still stops the ball without damage |
| Frozen teammate in the way | It blocks balls too (ice-block cover) |
| Total Freeze in the last second | Allowed. Score is stones standing |
| Player disconnects | Short reconnect window, then a bot takes over |
| Whole team leaves | That team forfeits |
| Hits farmed for points | No points per hit |
| Scores leak to the second team | Hidden until the end |
| Toss advantage | Both teams play both roles with identical conditions |

---

## 14. Technology and networking (kept simple)

**Suggested stack:** Phaser 3 (rendering, touch and keyboard input) in the browser, Node.js with Socket.IO on the server, one shared constants file.

**How it works (plain words):**
1. The player's browser sends only **inputs**: move direction, throw angle, action key pressed.
2. The **server** runs the game: moves players, flies balls, checks hits, counts stones, scores. It sends the state to everyone about 20 times per second.
3. Browsers just draw what the server says (with smoothing). This stops cheating and "I hit him!" arguments.

**Structure tip:** write the game as one pure function `step(state, inputs, dt)`. The same function runs on the server and in tests, and bots simply produce inputs. This is the easiest way to avoid bugs.

**Bots (MVP):** Striker bot: nearest stone → tower → stack, thaw a nearby frozen teammate if the area looks clear, avoid mud. Defender bot: fetch the nearest ball, throw at the nearest unfrozen Striker or the tower. Bots have a 0.5 s reaction delay and aim error of about ±8° so they are beatable.

**தமிழ்ல:** Browser inputs மட்டும் அனுப்பும். Server தான் "hit ஆச்சா?", "எத்தனை stone?" னு முடிவு பண்ணும். அதனால எல்லாருக்கும் ஒரே result.

---

## 15. Starting values (all **[tunable]**)

| Item | Value |
|---|---|
| Arena | 1200 × 800 units. Tower at the centre |
| Guard circle radius | 100 |
| Throw line distance (opening throw) | 350 from the tower |
| Near / far scatter radius | 160 / 300 |
| Player speed (normal / carrying / mud) | 220 / 180 / ×0.5 |
| Player hit radius | 20 |
| Ball drawn / hit radius | 10 / 16 |
| Ball speed / range | 700 u/s / 450 u |
| Aim assist | up to 6° when within 40 units of the target |
| Tower drawn / hit radius | 28 / 50 |
| Stack time | 1.0 s (0.6 s with a teammate) |
| Guard-circle limit | 2 Strikers |
| Freeze / thaw time / thaw immunity | 5 s / 1.5 s / 2 s |
| Thaw distance | 60 |
| Handoff distance | 150 |
| Total Freeze starts after | 15 s |
| Opening throw time | 10 s |
| Round time T | 120 s |
| Strikers locked out of guard circle | first 8 s |
| Tower completion hold | 3 s |
| Shield pickups | at 30 s and 75 s |
| Hurdles | at 40 s and 85 s, 10 s each, 5 s warning |
| Ball auto-return (inside guard circle) | 3 s |
| Players | 3v3 (2 balls) / 2v2 (1 ball) |

---

## 16. Build order and priorities

Build and test **offline with bots first**, then add the network. This is the safest order for a first game project.

| Step | What | Priority |
|---|---|---|
| 1 | One player moving on a canvas, with walls | P0 |
| 2 | Pick up and throw a ball, with an aim line, stops at first object | P0 |
| 3 | Tower as a number, hit −1, stone appears at a fixed spot | P0 |
| 4 | Stones: scatter, carry, stack with hold-timer | P0 |
| 5 | Freeze and thaw, Total Freeze check | P0 |
| 6 | Two-team local test with simple bots | P0 |
| 7 | Round timer, scoring, role swap, hidden scores | P0 |
| 8 | Server (authoritative) + rooms + room code | P0 |
| 9 | Mud hurdle, shield pickup | P0 |
| 10 | Mobile controls, pings | P1 |
| 11 | Opening throw with near/far scatter, Handoff, Crosswind, Night Mode | P1 |
| 12 | Tutorial, game-feel effects, end-screen awards | P1 |
| 13 | 2v2 mode, tie-break, reconnect | P1 |
| 14 | Defender pickup variant, more arenas | P2 (only if playtests ask for it) |

Do not add character abilities or more hazards until the core is proven fun and fair.

---

## 17. Playtest plan and success criteria

Test with at least 10 people, including at least 4 who do not usually play games.

| Question | Target |
|---|---|
| Can a new player understand the goal in under 60 seconds? | ≥ 8 of 10 |
| Do players finish a match? | ≥ 8 of 10 |
| Do they ask to play again? | ≥ 5 of 10 |
| Do Strikers complete the tower? | roughly **45–55%** of rounds |
| When completed, how long does it take? | about **60–80% of T** |
| Do Defenders hit the tower sometimes (not never, not always)? | a few times per round |
| Does Total Freeze happen sometimes (not never, not every round)? | in roughly 10–25% of rounds |
| Does one team win much more often because it struck first? | No |
| Is any hurdle deciding rounds alone? | No |
| Do players understand why a hit happened? | Yes |

**What to tune if wrong:**
- Strikers win too much → reduce T, or increase freeze time, or enlarge the tower hit radius.
- Strikers lose too much → increase T, or shorten freeze, or shorten stack time.
- Tower never hit → increase tower hit radius or aim assist. Tower always hit → decrease them.
- Total Freeze never happens → increase freeze time to 6 s. Too often → thaw faster, or increase immunity.
- Do **not** change role rotation or the scoring symmetry.

---

## 18. Q&A for the senior (தமிழ்ல பதில்கள்)

**1. உங்க game-ஐ எல்லாரும் விளையாடுவாங்களா?**
எல்லாரும் விளையாடுவாங்கன்னு உறுதியா சொல்ல முடியாது, ஆனா barriers-ஐ குறைச்சிருக்கோம். Seven Stone எல்லாருக்கும் தெரிஞ்ச game. Browser link-ல போகலாம், signup இல்ல, match 5 நிமிஷம் தான், 30 வினாடி tutorial இருக்கு, ஆள் பத்தலன்னா bots நிரப்பும், 2v2-ம் இருக்கு. அப்புறம் 10 பேர் வச்சு playtest பண்ணி, "match முடிச்சாங்களா, திரும்ப விளையாடணும்னு கேட்டாங்களா"ன்னு அளந்து பாப்போம்.

**2. Ball சின்னதா இருக்கே, tower-ஐ எப்படி கலைப்பீங்க?**
Ball-ஐ screen-ல சின்னதா வரைவோம், ஆனா hit area அதைவிட பெரிசு (radius 10 வரைஞ்சா 16 hit). Tower-ஐ 28 radius-ல வரைஞ்சு 50 radius hit area வைப்போம். அதனால 400 unit தூரத்துல இருந்து கிட்டத்தட்ட ±9° தப்பா குறி வச்சாலும் படும். Aim assist சேர்த்தா ±15°. Aim line-ம் காட்டுவோம், ball எங்க நிக்கும்னு தெரியும். Original Lagori-லயும் ball சின்னது தான், அங்க பல attempts இருக்கும். நாங்க hit area-வால ஈடுகட்டறோம்.

**3. Tower கீழ விழறது physics-ஆ?**
இல்ல. Tower ஒரு *number* (0–7). Hit ஆனா அது 1 குறையும், விழற animation வெறும் அலங்காரம். இதனால எல்லா browser-லயும் ஒரே result வரும், sync bugs வராது.

**4. Ball-ஐ எறியறதுக்கு physics valid-ஆ இருக்கா?**
Top-down game-ல உயரம் இல்ல. Ball நேர்கோட்டுல நிலையான வேகத்துல போகும் (700 u/s), 450 unit வரைக்கும் தான் போகும், வழியில முதல்ல தட்டற பொருள்ல நிக்கும், அங்கயே கீழ விழும். Stone தூக்கிட்டு போனா மெதுவா நடப்பாங்க. Wind ball-ஐ பக்கவாட்டுல தள்ளும். Player-க்கு உணரக்கூடிய physics மட்டும் வச்சிருக்கோம்.

**5. Players-க்குள்ள collaboration எப்படி?**
Strikers: freeze ஆன friend-ஐ thaw பண்றது, ரெண்டு பேர் சேர்ந்து stack பண்ணா வேகமா முடியும், friend முன்னாடி நின்னு ball-ஐ தடுக்கறது. Defenders: எல்லாரையும் ஒரே நேரத்துல freeze பண்ணனும் (Total Freeze), ரெண்டு பக்கத்துல இருந்து தாக்கணும், ball இல்லாதவங்க கீழ விழுந்த ball-ஐ எடுத்து teammate-க்கு Handoff பண்ணுவாங்க. Pings இருக்கு, voice chat வேண்டாம்.

**6. Ball-ஐ pass பண்றது work ஆகாதுன்னு சொன்னேனே. அப்ப என்ன பண்ணுவீங்க?**
சரி, அதனால throw-pass-ஐ எடுத்துட்டோம். இப்ப Handoff — teammate பக்கத்துல இருக்கும்போது ஒரு key அழுத்தினா ball அவங்களுக்கு உடனே மாறும். குறி பாக்க வேண்டாம், ball பறக்காது. அதோட, உங்க freeze idea-ஐ core mechanic-ஆ எடுத்துக்கிட்டோம்.

**7. Freeze unfair இல்லையா? ஒருத்தனை freeze பண்ணிட்டே இருக்கலாமே?**
இல்ல. 5 வினாடிக்கு அப்புறம் தானா thaw ஆகும். Thaw ஆனவருக்கு 2 வினாடி immunity — ball அவரை தடுக்கும், ஆனா freeze ஆகாது. அதனால தொடர்ந்து freeze பண்ண முடியாது. யாரும் game-ல இருந்து வெளியேறமாட்டாங்க, காத்திருக்கவும் மாட்டாங்க.

**8. எல்லா Strikers-ம் freeze ஆயிட்டா?**
அது Total Freeze — Defenders ஜெயிப்பாங்க, round முடியும். முதல் 15 வினாடி இது வேலை செய்யாது. 5 வினாடிக்குள்ள 3 பேரை 2 balls-ஆ freeze பண்ணணும்னா Defenders நல்லா சேர்ந்து விளையாடணும். அதனால இது teamwork-ஐ கட்டாயப்படுத்தும்.

**9. Strikers எப்படி ஜெயிப்பாங்க? Defenders மட்டும் வலுவா இல்லையா?**
Strikers-க்கு shield, thaw immunity, ice-block cover, two-builder stacking இருக்கு. Defenders-க்கு guard circle-க்குள்ள போக முடியாது, ball-ஐ fetch பண்ணணும். Playtest-ல Strikers 45–55% rounds-ல முடிக்கணும்ன்னு target. இல்லன்னா T, freeze நேரம், hit area மாத்தி tune பண்ணுவோம்.

**10. Toss-ல ஜெயிச்சவங்களுக்கு advantage இல்லையா?**
இல்ல. ரெண்டு team-ம் ரெண்டு roles-ம் விளையாடும், arena, stones, pickups, hurdles எல்லாம் ரெண்டு round-லயும் ஒரே மாதிரி. Toss order மட்டும் தான் தீர்மானிக்கும். Scores-ம் இரண்டாவது round முடியற வரைக்கும் மறைச்சு வைப்போம்.

**11. Mobile-ல ஒரு சின்ன ball-ஐ எப்படி குறி வைப்பாங்க?**
இடது கட்டை விரல்ல joystick, வலதுல drag பண்ணி aim, விட்டா throw. Aim line, பெரிய hit area, aim assist எல்லாம் இருக்கு, அதனால துல்லியம் வேண்டாம்.

**12. Cheating, lag?**
Server தான் முடிவு பண்ணும் (hit, stones, score). Browser inputs மட்டும் அனுப்பும். அதனால cheat பண்ண முடியாது, "நான் அடிச்சேன்"ன்னு சண்டையும் இல்ல.

**13. ஆள் பத்தலன்னா?**
2v2 mode (1 ball). Bots empty அல்லது disconnect ஆன slots-ஐ நிரப்பும். Room code வச்சு friends தனியா விளையாடலாம்.

**14. Game போரடிக்காதா, ஒரு தடவை விளையாடிட்டு விட்டுடுவாங்களா?**
ஒவ்வொரு round-லயும் வேற hurdles (Mud, Crosswind, Night), shield pickups, near/far scatter. Thaw rescue, Total Freeze, கடைசி stone போன்ற தருணங்கள் இருக்கு. Match முடிஞ்சா awards ("Most thaws"…) காட்டுவோம், "Rematch (sides swap)" button இருக்கும்.

**15. Round இழுத்துட்டே போகுமா?**
இல்ல. 120 வினாடி limit, கடைசி 20 வினாடி pressure. Guard circle-ல 2 பேர் தான், hiding score தராது.

**16. Ball எங்கயாவது போய் மாட்டிக்கிட்டா?**
Arena-ல walls இருக்கு, ball வெளிய போகாது. Guard circle-க்குள்ள விழுந்தா (Defenders போக முடியாத இடம்) 3 வினாடில spawn point-க்கு திரும்பும்.

**17. எவ்வளவு நேரத்துல build பண்ண முடியும்?**
நிச்சயமான நாள் சொல்ல மாட்டேன், ஏன்னா இது என் முதல் game. ஆனா order தெளிவு: முதல்ல offline-ல throw, tower, freeze (steps 1–7), அப்புறம் server, அப்புறம் polish. P0 முடிஞ்சா விளையாடக்கூடிய game கிடைக்கும், மீதி எல்லாம் அதுக்கு மேல சேர்க்கறது.

**18. இந்த numbers எல்லாம் எப்படி வந்தது?**
இவை தொடக்க மதிப்புகள் (starting values), playtest பண்ணாம சரின்னு சொல்ல முடியாது. அதனால தான் Section 17-ல target வச்சு, எதை மாத்தணும்னு விதி எழுதியிருக்கோம்.

---

## 19. Glossary (தமிழ் விளக்கம்)

| Term | Meaning |
|---|---|
| **Hitbox / hit area** | ஒரு பொருளோட "தொடக்கூடிய" பகுதி. வரைஞ்ச size-ஐவிட பெரிசா வைக்கலாம் |
| **Projectile** | எறிஞ்சு பறக்கற பொருள் (ball) |
| **Aim assist** | குறி கொஞ்சம் தப்பா இருந்தா game கொஞ்சம் திருப்பி உதவறது |
| **Server-authoritative** | Server தான் உண்மையான result-ஐ முடிவு பண்ணும் |
| **Tick** | Server ஒரு வினாடியில எத்தனை தடவை game-ஐ update பண்ணுது (20/s) |
| **Freeze / Thaw** | உறைய வைக்கறது / உறைஞ்சவரை விடுவிக்கறது |
| **Total Freeze** | எல்லா Strikers-ம் ஒரே நேரத்துல freeze |
| **Handoff** | அருகில் இருக்கும் teammate-க்கு ball-ஐ உடனே கொடுக்கறது |
| **Guard circle** | Tower சுத்தி உள்ள வட்டம். Strikers 2 பேர் மட்டும், Defenders உள்ள போக முடியாது |
| **[tunable]** | Playtest பாத்து மாத்தப்போற number |
| **P0 / P1 / P2** | முதல்ல செய்யணும் / அப்புறம் / தேவைன்னா மட்டும் |
| **Game feel / juice** | Sound, shake, effects — game உயிரோட இருக்கற மாதிரி உணர வைக்கறது |

---

## 20. Assumptions and open points

Assumptions made so the document could be finished without more questions:
1. Top-down 2D browser game, 3v3 as the main mode.
2. A hit freezes instead of removing lives, and the earlier lives, respawn and immunity rules are dropped.
3. The opening throw is brought back as a single, consequential throw (near/far scatter), reversing v2 §5. If it is too much work, use "always near".
4. Defender collaboration relies on Total Freeze, pincer play and Handoff, not on throw-passes.

Open points that only playtests can settle:
- Whether 5 s freeze and 2 balls make Total Freeze too rare or too common.
- Whether the tower hit radius (50) and aim assist (6°) give the right number of tower hits.
- Whether Crosswind and Night Mode help Defenders or hurt them too much.
- Whether the opening throw's near/far scatter gives a skill gap that feels unfair between teams.

**Central rule (unchanged):** every team must attack once, defend once, and face the same arena conditions.
