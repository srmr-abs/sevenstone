# Seven Stone — Multiplayer Game Design Document

**Document status:** Initial design proposal  
**Platform:** Web browser (desktop and mobile)  
**Working format:** Online team multiplayer  
**Core promise:** Preserve the recognizable Seven Stone loop while making teamwork, movement, and defending the tower fun for both teams.

---

## 1. Game concept

Two teams take turns playing as **Strikers** and **Defenders**.

- **Strikers** knock down the seven-stone tower, collect its scattered stones, and rebuild it inside a marked area.
- **Defenders** use balls placed around the arena to hit Strikers or knock stones off the tower.
- Strikers can protect the rebuild by moving, collecting shields, and taking risks to block incoming balls.
- Each team gets one Striker round and one Defender round. The winner is determined by performance across both roles, not by the toss.

The game should feel like Seven Stone first. Hurdles and pickups add variety, but must not decide the match by luck.

## 2. Match format

- **Recommended MVP:** 3v3, with 4v4 considered after playtesting.
- A match has **two rounds**. The toss decides which team starts as Strikers.
- In round two, the teams swap roles.
- Each Striker turn has a **150-second rebuild timer**. The opening tower-break sequence happens before that timer starts.
- Include a short team-ready countdown before each round.

This guarantees that both teams attack and defend once, even if the toss winner has a better first-round start.

## 3. Round flow

### A. Opening strike

1. The Striker team chooses a player to take the opening throw.
2. The team has up to **three attempts in 15 seconds** to knock the tower down. Defenders cannot throw during this phase.
3. If the tower is still standing after the attempts, it is automatically scattered and the round proceeds. This fallback prevents a missed opening shot from stopping the match before the main gameplay begins.
4. The seven stones scatter into the arena. Their locations are fixed and reachable; do not place stones in inaccessible or unfair locations.

### B. Rebuild and defend

1. The 150-second timer starts as soon as the stones scatter.
2. During the first **8 seconds**, Strikers cannot enter the marked tower guard area. They may still move toward and collect stones. Defenders can use this short window to spread out.
3. After the grace period, Strikers may enter the guard area and protect the tower while teammates collect and stack stones.
4. A tower counts as rebuilt when all seven stones are stacked and remain standing for **3 seconds**. The Striker round ends immediately when this condition is met.
5. If time runs out first, the round ends and the standing tower progress is scored.

## 4. Team actions and combat rules

### Strikers

- Each player starts with **3 lives**.
- A ball hit removes one life. After a hit, that player has **3 seconds of hit immunity** to prevent repeated hits from feeling unavoidable.
- At zero lives, the player is out for **8 seconds**, then respawns at the edge of the arena with one life. Give 2 seconds of respawn protection during which the player cannot collect stones or interact with the tower.
- Players may carry one stone at a time. A teammate can continue collecting or building while another player is under pressure.
- After the initial 8-second grace period, a Striker may body-block a ball heading toward the tower. Blocking costs one life and cannot be repeated by that player during the 3-second hit-immunity window.
- At most **two Strikers** may stand inside the small tower guard area at once. This leaves space for the rest of the team to collect and rebuild.

### Defenders

- Defenders have **two active balls** in the arena. A ball that goes out of bounds returns after a short, fixed delay.
- Defenders can throw at Strikers or at the tower. A direct tower hit removes **one topmost stone**, not the whole tower.
- Defenders may pass the ball to teammates. A short throw cooldown prevents one player from firing continuously and gives the other team time to react.
- Hits do not award separate kill points. The main defensive objective is to delay the rebuild; this avoids farming repeated hits on one player for an inflated score.

### Pickups

- Only the active Striker team can collect **life** and **shield** pickups. A life pickup restores one life, up to the 3-life maximum. A shield blocks one hit.
- Pickups appear at announced, neutral locations that are equally reachable from both sides of the arena.
- Use the same pickup types, locations, and timing in both role-swapped rounds of a match. This keeps random drops from deciding which team gets the advantage.

## 5. Hurdles

Use only these three hurdles in the initial design. Each has a **5-second warning**, lasts **10–12 seconds**, and affects both teams under the same rules. Trigger two hurdles per round in fixed time windows—for example, around 45 seconds and 95 seconds. Randomly select from the three, but reuse the same hurdle schedule in the second, role-swapped round.

1. **Night Mode** — The arena darkens briefly. Players, balls, and stones retain clear outlines so the event is challenging without making targets impossible to see.
2. **Crosswind** — Wind shifts thrown-ball trajectories. Show the wind direction clearly so Defenders can adjust their aim and Strikers can anticipate incoming throws.
3. **Mud** — A clearly marked area temporarily slows movement. Keep it to part of the arena so players can route around it rather than lose control of their character.

Hurdles must never automatically destroy a completed tower or remove stones. They should change decisions, not erase progress at random.

## 6. Fair scoring for both roles

Each team’s Striker performance is scored from **0 to 100**. Its Defender score is the complement of the opposing team’s Striker score. This makes each round worth 100 points in total and gives each team one equal chance at each role.

### Striker score

- **Incomplete tower:** 10 points for each correctly stacked stone still standing when time expires, up to 60 points.
- **Completed tower:** 70 points, plus a speed bonus of up to 30 points based on time remaining.
- Formula for a completed tower: **70 + 30 × (seconds remaining ÷ 150)**.
- Completion is only valid after the tower has stood for 3 seconds.

### Defender score

**Defender score = 100 − the opposing Striker score.**

### Match total

- **Team A total = Team A’s Striker score + 100 − Team B’s Striker score.**
- **Team B total = Team B’s Striker score + 100 − Team A’s Striker score.**
- The higher total wins. The maximum is 200 points per team.

This scoring rewards fast, successful rebuilding while also rewarding Defenders for stopping or slowing the opposing rebuild. It avoids giving either role extra points simply for repeated hits or easy actions.

### Tie-break

If the match totals are tied, play a **45-second sudden-death round for each team as Strikers**, with identical arena conditions and no hurdle. Compare their tower progress using the same scoring rules. If still tied, compare completion time; if neither completes, compare the number of standing stones.

## 7. Balance safeguards

- Both teams play Striker and Defender once; the toss only decides the order.
- Use the same arena layout, stone positions, pickup schedule, and hurdle schedule for the paired rounds.
- Keep stones reachable and ball spawn points evenly distributed.
- Give Strikers lives, hit immunity, shield pickups, and limited tower body-blocking.
- Give Defenders a limited supply of balls, the ability to target either players or the tower, and a predictable return for out-of-bounds balls.
- A direct ball hit can remove only one topmost stone; a hurdle cannot erase tower progress.
- Avoid permanent player elimination, which can leave one team effectively outnumbered for most of a round.
- Test the game with new players as well as experienced players. If one role wins more often, adjust ball count, grace period, or tower-hit impact—not the role rotation or scoring symmetry.

## 8. Web game controls and networking

- Build the first version as a **top-down 2D browser game**.
- Support keyboard movement and mouse aiming on desktop, plus touch movement and drag-to-aim on mobile.
- Provide quick team pings such as “Ball,” “Tower,” and “Need help” so coordination does not require voice chat.
- Use server-authoritative validation for hits, lives, stone placement, and scores to reduce cheating and lag disputes.
- If a player disconnects, allow a short reconnect window. For the first prototype, a simple temporary bot can fill the slot if needed.

## 9. MVP scope

Build and test these before adding more content:

1. One arena and 3v3 online rooms.
2. Toss, role rotation, opening strike, and the 150-second rebuild timer.
3. Seven stones, two Defender balls, lives, respawn, tower blocking, and shield/life pickups.
4. The three hurdles: Night Mode, Crosswind, and Mud.
5. The two-round scoring system and tie-break.
6. Basic pings and mobile-friendly controls.

Do not add extra character abilities or many arena hazards until playtests show that the core match is fair and fun.

## 10. Playtest success criteria

Before expanding the game, test whether:

- Both roles feel useful and enjoyable, not like one is only waiting for the other.
- Neither team wins much more often when it plays Striker first.
- A typical round ends close to the 150-second limit, without frequent stalls.
- Players understand why a hit or tower collapse happened.
- Pickups and hurdles create choices without deciding the winner by chance.

The central balance rule is simple: **every team must attack once, defend once, and face the same arena conditions.**