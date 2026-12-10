# Seven Stone: Questions a Senior Game Developer Will Ask

*I checked the simple story document like a senior would. This is the list of hard questions, with an easy answer for each.*

**Legend:** ✅ we have a good answer. ⚠ we need to make a decision. ❌ a real gap, fix it before the meeting.

---

## Part A: The 6 biggest problems (fix these first)

### A1. ❌ Size stacking: the rules are not finished
**Senior asks:** "What exactly is a wrong order? How does a player know which stone to pick? How do they fix a mistake? What does a wobbly tower do?"

**Why it matters:** We added "stack by size", but only the idea. The game needs exact rules, or two people will build it two different ways.

**Proposed rules (simple):**
1. Stones are numbered **1 (biggest) to 7 (smallest)**. The number is written on the stone, so players do not depend on size alone.
2. The tower is **balanced** if every stone is smaller than the one below it.
3. The game **does not block** a wrong stone. It lets you place it, and the tower shows a red wobble.
4. **Wobbly tower:** the next frisbee hit knocks down every stone from the wrong stone upward. In Crosswind, a wobbly tower collapses the same way after 3 seconds of wind.
5. **Fix:** a Striker can hold the button for 1 second to take the top stone back off.
6. **Help:** the screen shows "Next stone: 3", and that stone glows on the ground. This stops a long search for the right stone.
7. **Points:** only stones from the base up to the first wrong stone count as "correct".

**Side effect to tell the senior:** the older rule "hurdles never destroy stones" now has one exception, a wobbly tower in Crosswind. That is intended, because it is the Striker's own mistake.

**தமிழ்ல:** சரியான order, தப்பான order, தப்பா வச்சா என்ன ஆகும், எப்படி சரி பண்றது, எந்த stone-ஐ எடுக்கணும்னு எப்படி தெரியும் — இது எல்லாத்துக்கும் முடிவு வேணும். மேல இருக்கற 7 rules அதுக்கான proposal.

---

### A2. ❌ Top-down view cannot show a tower's height
**Senior asks:** "You said a top-down 2D game. From above, how does the player see a pyramid?"

**Answer:** From above, the tower looks like a **target made of rings**: the big stone is the outer ring, the small stone is the inner circle. Add a small **side-view picture** on the screen corner that shows the stack. Wrong stones glow red there.

**தமிழ்ல:** மேலே இருந்து பாத்தா பிரமிட் தெரியாது. அதனால tower-ஐ வட்டங்களா (target மாதிரி) காட்டணும், மூலையில சின்ன side-view வைக்கணும்.

---

### A3. ⚠ Frisbee numbers are not decided, and a real frisbee curves
**Senior asks:** "A real frisbee glides and curves. Is yours a straight line? How big is it? Does it make the game too easy?"

**Answer:**
- It is a straight line, with fixed speed and fixed range. We keep real behavior out on purpose, so the game stays predictable.
- A frisbee is **light**, so **wind pushes it more**. This fits our Crosswind hurdle well.
- Starting size: the hit radius is about **22** (the old ball was 16). The tower hit area stays near 50.
- With these numbers the tower can be hit with about **±10°** of aiming error from 400 units. Check this in a playtest, because a bigger disc could make Defenders too strong.
- Why a frisbee freezes a person: it is a game rule. Show it as an **"ice disc"** with an ice effect.

---

### A4. ❌ Lag: whose position counts when the frisbee hits?
**Senior asks:** "A player has 100 ms ping. He sees himself dodging, but the server says he was hit. Who is right?"

**Answer (simple):**
- The **server is always right**. It uses its own positions.
- Other players are shown about 100 ms in the past, smoothly (called interpolation).
- Your own movement is shown **at once** on your screen, and the server corrects small errors.
- First version: we aim for players with ping under about 150 ms. Later we can add **lag compensation**: the server checks the hit using where the target was a moment ago, with a maximum of 150 ms.
- Say honestly: "I haven't built lag compensation yet, and I know it is the first thing to add if players complain."

---

### A5. ⚠ "Hidden score" does not really hide anything
**Senior asks:** "In round 1, Blue defends and watches Red build. So in round 2, Blue already knows if Red finished and how fast."

**Answer:** True. We can hide the **numbers**, but not what Blue saw. Two honest options:
1. **Accept it.** Chasing a target is exciting, like a cricket chase.
2. **Measure it.** In playtests, check if the team that plays second wins more often. If yes, tune the scoring.

Do not say "scores are secret, so it is fair". Say "the numbers are hidden, the chase is a known effect, and we will measure it."

---

### A6. ❌ The scope is too big for one fresher
**Senior asks:** "What will you show me first? Network, hurdles, bots, mobile, stacking, freeze... that is a lot."

**Answer (cut it into 3 slices):**
| Slice | What it contains | Network? |
|---|---|---|
| 1. Core game | One screen. Move, pick up stones, stack by size, frisbee, freeze and thaw, timer | No. Play locally with bots |
| 2. Online | Server decides everything, rooms with a code, two rounds, score | Yes |
| 3. Extras | Mud, Crosswind, Night Mode, shields, mobile controls, tutorial | Yes |

Show **Slice 1 first**. It already proves the game is fun.

---

## Part B: Questions about the frisbee and hits

| # | Senior asks | Short answer | Status |
|---|---|---|---|
| B1 | A fast frisbee may jump over a player between two updates ("tunneling"). How do you catch that? | At 700 units/second and 20 updates/second the frisbee moves 35 units per update. A player's hit zone for the frisbee is about 84 units wide (2 × (20 + 22)), so at these numbers it cannot skip over. But if we raise the speed or lower the update rate, it can. So test the **whole line** the frisbee travelled (a "swept" test), not just its end point | ✅ |
| B2 | Two objects are in its path. Which one is hit? | The one **closest along the path**. The frisbee stops there. | ✅ |
| B3 | Two frisbees hit two players at the same moment. Who goes first? | Use a fixed order (by player number), so every run gives the same result | ✅ |
| B4 | Aim assist: does it help mobile players more? Can bots abuse it? | The server applies the assist, so the client cannot fake it. Use the same assist for everyone. If mobile feels harder, raise only the tower assist | ⚠ |
| B5 | A frisbee lands where nobody can reach it | If it stops inside the guard circle, it returns to its start point after 3 seconds | ✅ |
| B6 | Can a Striker be hit while thawing a friend? | Yes. That is the risk of the rescue | ✅ |
| B7 | Does a frozen player stop the frisbee? | Yes. It stops there and does nothing, so frozen friends work as a wall | ✅ |

---

## Part C: Questions about the tower and stacking

| # | Senior asks | Short answer | Status |
|---|---|---|---|
| C1 | Your tower was "a number from 0 to 7". Now it has order. What is stored? | An **ordered list of stone numbers**, for example `[1, 2, 3, 5]`. Balanced if each number is bigger than the one before | ✅ |
| C2 | Seven sizes from above: can players tell them apart? | Use a number on each stone and different colors, not size only | ✅ |
| C3 | Two builders stack at the same time. Which stone goes first? | The server handles one stack action at a time. If both stack the same moment, the lower number goes first and the other stone waits one update | ⚠ |
| C4 | Does a big stone slow a player more than a small one? | Optional. It would be "realistic", but it adds work. Skip it in version 1 | ⚠ |
| C5 | Wrong order makes it wobbly. Isn't the game too hard now? | The help arrow ("Next stone: 3") and the glow fix most of it. Also the take-off option. If completion is below the target in playtests, show the help arrow stronger or make wobble less harsh | ⚠ |
| C6 | What happens when the tower is hit while wobbly and the hit stone drops? | All stones above the wrong one fall and land at the fixed spot next to the tower. Players can pick them up again | ⚠ |
| C7 | Where does the fallen stone go? | A fixed, reachable spot. Not random | ✅ |

---

## Part D: Questions about networking and cheating

| # | Senior asks | Short answer | Status |
|---|---|---|---|
| D1 | What does the browser send? | Only **inputs**: move direction, aim angle, button pressed. Not positions | ✅ |
| D2 | Can a player cheat? | The server checks speed, throw rate, and distance for pickup and thaw. A hacked browser cannot say "I hit him" | ✅ |
| D3 | How often does the server update? | About 20 times a second. With only 6 players, 7 stones and 2 frisbees, the data is small | ✅ |
| D4 | A player disconnects. What then? | Short reconnect time, then a bot takes the slot | ✅ |
| D5 | Is there a random part? | Only the hurdle choice, from a **seed** (a stored number), so both rounds repeat the same schedule | ✅ |
| D6 | Will the server handle many rooms? | Version 1 is one Node server with a few rooms. Scaling comes later, only if people play | ✅ |

---

## Part E: Questions about balance and fun

| # | Senior asks | Short answer | Status |
|---|---|---|---|
| E1 | Total Freeze: will it end rounds too early? | It cannot happen in the first 15 seconds, and freeze is only 5 seconds. We want it in about 10–25% of rounds. If it is too often, shorten freeze or lengthen the 2-second safe time | ⚠ |
| E2 | Will Defenders ever hit the tower with a big stone pile? | Tower hit area is bigger than its drawing. Target: a few tower hits per round | ⚠ |
| E3 | One button does thaw, stack, pick up, handoff. Which one runs when I press it? | Priority: **thaw first, then stack**. Picking up stones is automatic when you walk over them. Handoff works only for Defenders, so there is no clash | ⚠ |
| E4 | Can a team hide and wait? | Only 2 Strikers fit in the guard circle, and hiding gives no points | ✅ |
| E5 | Does the near/far scatter after the opening throw decide the match? | It costs only walking time, not the round | ✅ |
| E6 | Does the first-throw skill make the game unfair between teams? | It is skill, like in the real game. If playtests say it is unfair, always use the "near" pattern | ⚠ |
| E7 | In 2v2 with one frisbee, is Total Freeze too easy or too hard? | Unknown. Test it. It may need a shorter freeze time in 2v2 | ⚠ |
| E8 | Does a frozen team get stuck losing (snowball)? | Thaw and the 2-second safe time give a way back, and nobody is out of the game | ✅ |
| E9 | How will you know the game is fun? | Log events (freezes, thaws, tower hits, finish time) and ask playtesters. Targets are in the big document, section 17 | ✅ |

---

## Part F: Questions about mobile and the build

| # | Senior asks | Short answer | Status |
|---|---|---|---|
| F1 | On a phone, objects look tiny. Fingers cover the screen. | Landscape only, camera zoomed to the action, big touch buttons, an aim line | ⚠ |
| F2 | Which tools? | Phaser 3 for the browser game, Node.js with Socket.IO for the server. One shared file holds all the numbers | ✅ |
| F3 | How will you test without 6 real people? | Bots play the other slots. Also run the game logic without a screen, to test many rounds fast | ✅ |
| F4 | Do you have art? | Not needed at first. Use circles and colors. Add art after the game feels good | ✅ |
| F5 | Bots now have to know stone order too. | Yes. Bot rule: always fetch the **next needed stone**. This is simple, so it is fine | ✅ |

---

## Part G: Where my documents do not match each other

Fix these before showing the senior:

| Item | Big document (v3) | Simple story |
|---|---|---|
| Throwing object | Ball | **Frisbee** |
| Tower | A number, 0 to 7 | **Ordered by size**, balanced or wobbly |
| Hurdles never remove stones | Written as a rule | Needs the wobbly exception |
| Hit sizes | Ball numbers | Not recalculated for the frisbee |
| Scoring | 10 per stacked stone | Only **correct-order** stones should count |

The simple story is newer. The big document needs updating to match, if you want to show it.

---

## Part H: How to answer when you do not know

Senior game developers like honest answers. Use these:

1. **"I decided X because Y."** (Example: "The tower hit area is bigger than the drawing so the frisbee is easy to land.")
2. **"I have not tested this. Here is how I will measure it."** (Playtest target and what I will change.)
3. **"This is outside the first version. I plan it for slice 3."**

Never say "it will work fine". Say "my starting numbers are X, and I will tune them after a playtest."

---

## Quick checklist before the meeting

- [ ] Write the 7 stacking rules from A1 on one page.
- [ ] Draw the tower as rings plus a side-view picture (A2).
- [ ] Decide the frisbee hit size, and recompute the tower hit range (A3).
- [ ] Practice the lag answer in 3 sentences (A4).
- [ ] Decide how you will answer the "hidden score" question (A5).
- [ ] Show Slice 1 as your first deliverable (A6).
- [ ] Update the big document so it matches the simple story (Part G).
