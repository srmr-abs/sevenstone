# Seven Stone — Design Updates (v2)

**Purpose:** This document contains only the points that change from `Seven_Stone_Game_Design_Document.md`. Anything not listed here stays exactly as in the original document (3v3 format, two rounds with role swap, lives, respawn, three hurdles, server-authoritative validation, etc.).

**Status:** Based on design reasoning, not playtesting. Values marked **[tunable]** are starting points to be adjusted from playtest data.

---

## 1. Ball and tower mechanics (replaces the physics-style behavior)

### 1.1 Ball is a straight-line projectile
- The game is top-down 2D, so there is no arc and no height. A thrown ball travels in a straight line at a fixed speed **[tunable]** and has a limited range **[tunable]**.
- The ball affects the **first object it touches** along its path: a player, the tower, or the arena boundary. It stops there.
- Crosswind (see 4.2) bends the path by a fixed, visible amount. It is applied by the server so every client sees the same result.

### 1.2 Tower is a number, not a physics object
- The tower is stored as a count of correctly stacked stones, from 0 to 7.
- A ball hit on the tower reduces the count by one (the topmost stone). The collapse is only an animation; no physics simulation decides the result.
- This keeps all players seeing the same outcome and avoids synchronization errors between browsers.

### 1.3 Tower hitbox
- The tower's hit area is **larger than its drawn size** **[tunable]**, and throws have light aim assist toward the tower when the aim line passes close to it **[tunable]**.
- Goal for playtests: Defenders should be able to hit the tower regularly, but only when Strikers' body-blocking has failed. If tower hits almost never happen, enlarge the hitbox or aim assist; if they happen too easily, shrink them.

### 1.4 Ball ownership and retrieval
- Only Defenders can pick up and throw balls. Strikers cannot touch them.
- A ball that lands in the arena stays where it stopped until a Defender picks it up.
- A ball that goes out of bounds returns to a fixed ball spawn point after a fixed delay **[tunable]**.
- Two balls are active at once, as in the original document. Defenders may pass between teammates.

---

## 2. Hits must have real consequences (new rule)

- When a Striker is hit while carrying a stone, the stone **drops at that spot**. It is not lost or randomly moved; any Striker can pick it up again.
- If the carrier is out (zero lives), the stone also drops at that spot.
- If the tower loses a stone to a ball hit, that stone is placed at a fixed, reachable spot next to the tower.

This ensures that Defenders' hits slow the rebuild even when the hit player respawns quickly, and that tower hits and player hits both matter.

---

## 3. Hit immunity and body-blocking (fixes a loophole)

- A Striker with hit immunity or respawn protection can still **block** a ball. The ball stops at that player and does no damage; it does not pass through them.
- Immunity only prevents damage. It must never make a blocker transparent to the ball.
- The 3-second immunity window and the limit of two Strikers inside the guard area remain as in the original document.

---

## 4. Hurdle changes

### 4.1 Night Mode
- Do not use full outlines for every object; that makes the hurdle meaningless. Do not use full darkness either.
- Use limited visibility: teammates are always clearly visible, nearby opponents and balls remain visible, and distant opponents are dim **[tunable]**.
- Keep a minimum-visibility floor so no player or ball becomes invisible.

### 4.2 Crosswind
- Wind direction and strength are shown on screen during the warning and for the full duration.
- It affects all balls the same way, using the server's wind value.

### 4.3 Mud
- The mud area slows **all players** who enter it, including Defenders and Strikers. It is placed on a route between the stones and the tower so it forces a routing decision, rather than blocking one team only.

### 4.4 Fairness statement (corrects the original wording)
- The three hurdles do not affect Strikers and Defenders identically in a single round. Night Mode and Crosswind mostly affect Defenders' aim; Mud mostly affects Strikers' movement.
- Balance comes from using **the same hurdle schedule in both role-swapped rounds**, so each team experiences the same hurdles once as Striker and once as Defender.
- During playtests, record which hurdles help which role, and adjust duration or strength if one consistently decides rounds.

---

## 5. Opening strike: removed

- The original opening strike phase (three attempts in 15 seconds, with fallback) is removed because the fixed scatter positions made the throw cosmetic.
- At round start, the tower automatically scatters into a **fixed, reachable pattern**. The countdown for the round starts at that moment.
- The first 8-second guard-area restriction for Strikers still applies.

---

## 6. Round timer and scoring changes

- Replace the fixed **150 seconds** with a tunable round time **T**. A starting value of **120 seconds [tunable]** is suggested, because with seven stones and three carriers the unpressured rebuild may be much shorter than 150 seconds.
- Playtest targets:
  - Strikers complete the tower in roughly **45–55%** of rounds.
  - Typical completed rounds finish at about **60–80% of T**.
  - If completion is much higher, reduce T or increase Defender impact; if much lower, increase T or Striker protection.
- Completed-tower score formula: **70 + 30 × (seconds remaining ÷ T)**. The incomplete-tower and Defender-score rules stay as in the original document.

---

## 7. Hide scores until both rounds finish (new rule)

- The second Striker team must not know the first team's time or score; otherwise it can play just enough to beat it.
- During the match, show only "Round complete". Show both teams' Striker scores and the winner after round two.
- Do not show running totals in the HUD, chat, or scoreboard until the match ends.

---

## 8. Pickups

- Life and shield pickups remain Striker-only, as in the original document. They are placed on neutral spots so collecting them has a cost: the Striker leaves the stones, tower, or guard area.
- **Playtest flag:** If Defenders feel they have no tools, add a Defender pickup such as an instant throw-cooldown reset. Test this as an optional variant; do not add it before playtests show a need.

---

## 9. Tie-break (replaces sudden death)

A full 45-second rebuild may not be possible, which would make sudden death end in another tie. Use this order instead:

1. Higher match total wins.
2. If tied, the team that completed more towers wins.
3. If still tied, the team with the faster completed tower wins.
4. If still tied, the match is a draw.

Because the speed bonus is continuous, a full tie should be rare.

---

## 10. Small-group support

- Provide a **2v2 mode** with the same rules, scaled down to two builders and one ball, for groups that cannot fill six slots.
- Add simple bots for the MVP: collect stones, stack, throw at the nearest Striker or tower, and avoid mud. Bots only fill empty or disconnected slots.
- Support private rooms with a room code so friends can start without waiting for matchmaking.

---

## 11. Summary of changes

| Area | Original | Updated |
|---|---|---|
| Ball | Unclear throw behavior | Straight-line projectile that stops at the first object |
| Tower | Stacked stones | Count from 0 to 7; collapse is animation only |
| Tower hit area | Not specified | Larger hitbox and light aim assist |
| Ball retrieval | Not specified | Only Defenders; ball stays where it lands |
| Hit consequence | Life loss only | Carried stone drops at that spot |
| Immunity | Could be passed through | Blocks the ball without damage |
| Night Mode | Clear outlines | Limited visibility with a floor |
| Mud | Part of arena | Slows all players on a routing path |
| Hurdle fairness | Called identical | Differs by role; balanced by same schedule in both rounds |
| Opening strike | Three attempts, fallback | Removed; fixed scatter pattern |
| Timer | 150 seconds | Tunable T, starting at 120 seconds |
| Score visibility | Not specified | Hidden until both rounds finish |
| Tie-break | Sudden death | Completed towers, then speed, then draw |
| Small groups | Not covered | 2v2, bots, and room codes |
