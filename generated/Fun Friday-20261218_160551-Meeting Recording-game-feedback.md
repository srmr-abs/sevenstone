# Game Feedback — Fun Friday Playtest

**Source:** `Fun Friday-20261218_160551-Meeting Recording-transcript.md`  
**Coverage:** Feedback and actionable observations from the approximately 54-minute playtest.  
**Note:** Feedback was given in mixed Tamil and English. The points below are consolidated and paraphrased in English; timestamps refer to the source transcript. Speaker labels are automatic and are not treated as verified identities.

## Table of contents

- [Executive summary](#executive-summary)
- [Status update](#status-update-2026-12-21)
- [Round 2 follow-up](#round-2-follow-up-2026-12-21)
- [December 21, 2026 follow-up: remaining issues](#december-21-2026-follow-up-remaining-issues)
- [Highest-priority fixes](#highest-priority-fixes)
  - [P0 — Gameplay blockers and control clarity](#p0--gameplay-blockers-and-control-clarity)
  - [P1 — Multiplayer flow and match understanding](#p1--multiplayer-flow-and-match-understanding)
  - [P1 — Gameplay balance and reliability](#p1--gameplay-balance-and-reliability)
- [Lower-priority polish and platform ideas](#lower-priority-polish-and-platform-ideas)
- [Suggested implementation order](#suggested-implementation-order)

## Executive summary

The clearest blocker is that players struggled to understand their role and operate the game—especially on mobile. The most repeated concerns were confusing/small controls, camera movement interfering with touch input, unclear or inconsistent role indicators, and awkward hold-based interactions. Multiplayer onboarding and replay flow also need attention: names are requested or lost more than once, lobby actions are confusing, and match outcomes/replay options are not obvious enough.

## Status update (2026-12-21)

**Round 2 implementation record:** all P0 items (1–7) and the P1 *Multiplayer flow and match understanding* items (8–14) were marked done; items 10 and 17 were already implemented. The status table below includes the additional follow-up findings.
**Not started:** P1 *Gameplay balance and reliability* items 15, 18, 19, and everything under *Lower-priority polish*. Item 16 was implemented in seconds, but needs the unit change recorded below.

| # | Item | Status | Reviewed feedback (2026-12-21) |
|---|---|---|---|
| 1 | Fix and clarify team roles | ✅ Fixed (round 2) | Role was visible but looked poor. Badge redesigned (see *Round 2*). |
| 2 | Mobile movement and camera input | ✅ Fixed (22 Dec) | Swipe/camera behavior was changed in round 2; controls are now medium-sized and translucent (see the December 21 follow-up). |
| 3 | Short-distance frisbee movement | ✅ Fixed (22 Dec) | One KICK control: tap = short kick, hold = long kick, on phone and desktop (see the December 21 follow-up). Still worth a real-phone check. |
| 4 | Desktop controls without a mouse | ✅ Fixed | Not yet confirmed in testing. |
| 5 | Unfreeze vs pick-up | ✅ Fixed (tap / hold) | Not yet confirmed in testing. |
| 6 | Hide unavailable actions | ✅ Fixed | Implemented, but not working properly on desktop. |
| 7 | Simplify hold-based actions | ✅ Fixed (round 2) | Holding was gone, but placing was slower than picking up. Placing is now one tap, same speed as picking up. |
| 8 | Name entry and persistence | ✅ Fixed | Needs to be checked. |
| 9 | Explicit edit action for usernames | ✅ Fixed | Fixed. |
| 10 | Duplicate names | ✅ Already implemented | Fixed. |
| 11 | Lobby and room controls | ✅ Fixed (22 Dec) | The waiting-lobby **Leave room** button was covered by another element and took no clicks; fixed (see the December 21 follow-up). |
| 12 | Host moderation | ✅ Fixed (22 Dec) | Host removal no longer blocks the name; the removed player can rejoin with the same username (see the December 21 follow-up). |
| 13 | Match completion and replay | ✅ Fixed | Not reviewed. |
| 14 | Training / onboarding | ✅ Fixed | Fixed, but needs a small improvement: the bot is staying idle. |
| 15 | Freeze, balance, pacing | ⏳ Open | Not reviewed. |
| 16 | Tower-building time | ✅ Fixed (22 Dec) | Now a host setting in minutes (1 to 5 in half-minute steps, default 5) for the round clock. |
| 17 | Configurable frisbee count | ✅ Already implemented | Fixed. |
| 18 | Playtest analytics | ⏳ Open | Not reviewed. |
| 19 | Stability and session issues | ⏳ Open | Not reviewed. |

Details of each change: `doc/Fun_Friday_Playtest_Fixes.md`. Tests: `game/tools/feedback.mjs` plus the existing mechanics, network and browser suites.

## Round 2 follow-up (2026-12-21)

Changes made for the review comments above. Everything below was checked with the automated suites unless it says otherwise.

### Fixed

| # | What was done |
|---|---|
| 1 | The team and role badge was redesigned: a team-coloured header (`RED TEAM` / `BLUE TEAM`), then a role icon (stone for Strikers, frisbee for Defenders), the role in large text and the job underneath. It no longer clips long names such as `DEFENDER`. It sits under the minimap. |
| 2 | Swiping never moves the screen any more, anywhere. An **eye button** replaces the zoom button in the top-right corner. Tap it (or press `V`) to enter **look mode**: drag the arena or tap the minimap to see what is happening, then tap the eye again to return to your player. A "LOOK MODE" note shows while it is on. The zoom button, the `Z` key and the Recenter button are gone. The eye answers a tap that comes straight after a swipe. |
| 7 | **Placing a stone is one tap**, as fast as picking up (about 150 ms in the browser test). Taking a wrong stone off the tower stays a short timed action. |
| 11 | The extra host-only PLAY AGAIN button was removed. Multiplayer shows **BACK TO LOBBY** and **MAIN MENU**; the host starts the next match from the lobby. Solo still shows PLAY AGAIN. |
| 16 | **Tower building time** is a host setting (Instant by default, 0.5 s, 1 s, 2 s). It is saved for new rooms and solo, set in the lobby, and applies from the next match, like the frisbee count. Settings also has a **volume control** (− / + buttons and a slider, saved in the browser). I read "tower building time" as the time to place each stone; the round length is unchanged. **Follow-up:** expose this setting in minutes rather than seconds (fixed 22 Dec: 1–5 minutes in steps of 0.5, see the December 21 follow-up). |

### Improved, but not confirmed on a real phone

| # | What was done | Why it is not closed |
|---|---|---|
| 3 | NUDGE on touch: it now has a visible caption, glows when a disc is in reach, reaches a little further than KICK (2.4 instead of 1.8 units), pushes a little further (about 1.3 units), shows a dust puff, and says "NO FRISBEE CLOSE · MOVE NEXT TO IT" when a tap finds nothing. | NUDGE already worked in the emulated phone before the change, so I never saw the failure you described. These are the likely causes (small visible effect, no feedback, tight reach), not a proven fix. Please try it on a phone. |
| 12 | The × is bigger, tapping it opens a "Remove NAME?" dialog (Cancel / Remove), and the lobby is no longer rebuilt every second. | Removing also worked in my emulated tests before the change. The likely causes were a tiny target, a two-tap arming step that looked like nothing happened, and the lobby rebuilding under a finger. Please try it on a phone. |

### Still open or not clean

- **Needs a real-phone check:** items 3 (NUDGE on mobile) and 12 (Remove in the lobby). I could not reproduce either failure, so the changes above target the likely causes.
- **Readability test**: the Chrome crash is resolved. It only happened when the test took a screenshot of a page in a background tab, which the new look of the page triggered. The test now brings the page to the front first. The test also assumed a 1-second hold to place a stone, so it now sets a 1 s building time. It still stops at the same later step it already failed at before this round (a "Defender" readout wait); that failure is not new.
- **Failures that already existed**, not caused by this work (they fail the same way on the previous code): the gear-position check in `uxtest.mjs`, the weather test, the "reload mid-round resumes" check in `flow.mjs`, and the late readability step above.
- Items 4, 5, 6, 8, 14 from the review are unchanged by this round. Item 6 ("Hide unavailable actions": not working properly on desktop) and item 14 ("the bot stays idle") still need a look.
- Docs updated in this round: README, `doc/Fun_Friday_Playtest_Fixes.md` and the rules in `doc/Seven_Stone_Simple_Story.md` (placing is now one tap, building time is a setting). The results screen was checked: it shows BACK TO LOBBY and MAIN MENU in multiplayer.

### Tests run in this round

`mechanics` 236/236, `nettest` 39/39, `selftest` (bots play a full match), `feedback`, `camera`, `holdtest`, `touch`, `practice`, `results`, `frisbees`, `menus`, `home`, `solo`, `facetest` all pass.

## December 21, 2026 follow-up: remaining issues

The follow-up review found that several behaviors described as fixed above were not fully resolved. This section records the remaining requirements and supersedes earlier status notes where they conflict.

1. **Allow kicked players to rejoin with the same username** — The host can remove a player, but the removed player is then blocked from rejoining with the same name. Treat removal as leaving the current room, not as a permanent name ban; allow that player to rejoin under the same username while still preventing two active players in the room from using the same name.

   > ✅ **Fixed (22 Dec).** The ban list is gone; a removed player can join again with the same name. A name in use by an active player is still refused.

   ![Host removal confirmation currently says the removed player cannot rejoin with this name](images/2026-12-21-host-remove-player-confirmation.png)

2. **Fix or remove the waiting-lobby Leave room button** — The button in the bottom-left corner currently does nothing when clicked. Make it reliably leave the room and return to the appropriate screen, or remove it if leaving is not supported there; do not leave a nonfunctional control visible.

   > ✅ **Fixed (22 Dec).** An invisible footer element covered the button and took the clicks. Clicks now reach the button and it opens the "Leave this lobby?" confirmation.

   ![Waiting lobby with the Leave room button in the bottom-left corner](images/2026-12-21-waiting-lobby-leave-room.png)

3. **Make kick input work consistently on desktop and mobile** — Short kick works on mobile, but is not effective enough on desktop. Improve desktop responsiveness and reliability. On mobile, replace the separate short-kick and long-kick buttons with one kick button: a tap performs a short kick and a press-and-hold performs a long kick. Make the two actions predictable and provide clear input feedback.

   > ✅ **Fixed (22 Dec).** One KICK control on phone and desktop: a tap (released within 0.3 s) is a short, safe kick; holding longer aims and charges the long kick. The separate NUDGE button was removed (N / Space still give the short kick). The button label shows what a tap and a hold do, a ring fills while a long kick charges, and the aim preview appears only once you are holding. On desktop, a HUD button that kept focus no longer swallows Space / Enter.

4. **Configure tower-building time in minutes** — The setting currently uses seconds. Change its user-facing units and options to minutes, and ensure the selected duration is applied consistently. Convert to seconds internally only if required by the game logic.

   > ✅ **Fixed (22 Dec).** Confirmed: this is the time the Strikers get to build the tower (the round clock). The host picks **1 to 5 minutes in steps of 0.5** (default 5) in Settings; it applies to all three rounds of the next match. The old per-stone placing time is gone from Settings (placing is one tap).

5. **Keep gameplay controls medium-sized and translucent** — Use a medium control size and enough transparency for players to see the ground beneath and around the controls. Preserve clear labels and usable touch targets without obscuring the play area. The available gameplay capture is a desktop view and does not show the mobile control overlay.

   > ✅ **Fixed (22 Dec).** Stick 190 (was 210) and buttons 148 / 132 (were 164 / 144), both translucent (idle opacity .4 / .5, solid when pressed). Labels stay readable and touch targets are unchanged. Needs a look on a real phone.

**Additional supplied captures:** These screenshots are included as general UI context; they do not directly show the tower-building setting or the mobile control overlay.

![Desktop gameplay view and keyboard control hints](images/2026-12-21-desktop-gameplay-controls.png)

![Round one results screen](images/2026-12-21-round-one-results-context.png)

## Highest-priority fixes

### P0 — Gameplay blockers and control clarity

1. **Fix and clarify team roles** — Players saw themselves or their team labeled as strikers while being expected to build, and some players took a long time to work out whether they were defenders or builders. Ensure role assignment, team color, on-screen role text, and available actions always agree. Show the role clearly at match start and during play. (17:17–17:51, 22:35–22:38, 42:23–42:29, 49:22–49:39)

   > ✅ **Fixed.** A team-and-role badge (e.g. `BLUE TEAM · STRIKER · Builds the tower`) stays on screen. The matchup screen says "YOU: BLUE TEAM · STRIKER · BUILD THE TOWER" and the recap/results name your team. The client's team now always follows the server's player list. Help calls Strikers "builders" and Defenders "kickers".
2. **Redesign mobile movement and camera input** — Players found movement and aiming difficult; the controls felt too small/low, and touching or moving a finger away from the controls could move the camera instead. Enlarge and clearly separate the movement/action area from camera input. Consider restricting camera swipe to a dedicated upper-screen area or using a player-follow camera, and offer zoom-out. (6:07–6:35, 7:22–7:53, 24:40–25:06, 43:24–44:43, 46:08–46:22)

   > ✅ **Camera follow-up from round 2:** Bigger, higher stick and buttons; camera swipes only start in the top 60% of a touch screen. ✅ **22 Dec:** controls are now medium-sized and translucent.
3. **Enable precise short-distance frisbee movement** — Allow players to move a frisbee a small distance at a time, including when it is near a ground corner, so they can adjust their aim. The current control sends it too far, making precise aiming and recovery difficult. (45:26–45:37)

   > ✅ **Round 2 implementation:** New Defender **NUDGE** (button / `N`) pushes a close frisbee about one unit, harmlessly, in the stick direction. It works out of corners. ✅ **22 Dec:** the NUDGE button was merged into KICK: tap = short kick, hold = long kick, on phone and desktop (N / Space still work).
4. **Make desktop controls independent of a mouse** — Desktop players asked how to aim while kicking and wanted keyboard-based aiming/redirecting rather than being forced to use the mouse or only eight fixed movement directions. Provide clear, dedicated desktop controls, including flexible directional aiming. Let desktop players hide mobile/touch control overlays. (2:10–2:38, 3:11–3:28, 25:41–26:33, 29:39–29:49)

   > ✅ **Fixed.** `← →` while holding KICK turn the aim smoothly (no mouse needed). The touch overlay is hidden by default on non-touch computers, and Settings has a Touch controls toggle. Help and the key strip list the keys.
5. **Separate or disambiguate nearby actions** — The same interaction button was reported to unfreeze a nearby teammate instead of picking up a nearby stone. Give unfreeze and pick-up distinct, predictable actions, or make context selection explicit so the intended action can be chosen. (24:12–24:34, 47:18–47:39)

   > ✅ **Fixed.** With a frozen teammate and a stone both in reach, a **tap** picks up/drops the stone and a **hold** thaws. The button label shows which.
6. **Hide unavailable striker actions** — Remove the stone-pickup action button for strikers when their role cannot pick up stones; do not show it in a disabled state. (24:12–24:34)

   > ✅ **Fixed.** The stone ACTION button is not shown to Defenders; they get KICK and NUDGE instead.
7. **Simplify hold-based actions** — Players found long-pressing to pick up, place, or throw stones slow and confusing; some said they could not aim or place reliably. Make the interaction feedback clear and consider a quicker tap/hold flow or adjustable hold duration. Explain charging/placement in the controls. (3:33–4:04, 21:16–21:25, 48:33–48:57, 52:50–53:02)

   > ✅ **Fixed.** A quick tap starts place / take off / thaw and the game keeps holding; a real early release still cancels. The button shows a progress ring, and Help explains it.

### P1 — Multiplayer flow and match understanding

8. **Improve player-name entry and persistence** — Players were asked to edit their name in multiple places, and names appeared to reset after leaving/rejoining. Persist the chosen name for the session (and make the persistence behavior clear), avoid duplicate prompts, and show the player’s name after joining. (12:12–13:35, 40:01–40:34, 41:18–41:32)

   > ✅ **Fixed.** One name per browser tab session, reused on create, join and lobby. Leaving a room no longer re-rolls it. The lobby shows "Playing as NAME".
9. **Require an explicit edit action for usernames** — Clicking the username text box alone should not place a cursor in it. Keep the field non-editable until the player clicks the edit icon; then show the cursor and open the on-screen keyboard on mobile. (40:01–40:34)

   > ✅ **Fixed.** Name boxes have no cursor and take no focus until the pencil icon is pressed; Enter finishes editing.
10. **Prevent duplicate player names** *(Already implemented)* — The playtest explicitly raised duplicate usernames as a lobby problem. Reject a name already in use and explain that the name is taken; consider a clear device/player identifier where needed. (38:45–39:29)

   > ✅ **Already implemented.** The error message was made friendlier ("That name is already taken in this room…").
11. **Make lobby and room controls clearer** — Improve discoverability of how to leave a room, return to the lobby, and create or join a game. Review the placement and appearance of the low-positioned Create Game button to reduce accidental taps. Simplify or clarify the room-code format, and ensure the displayed/copied code matches what joiners should enter. (12:12–13:59, 14:24–15:04)

   > 🟡 **Follow-up required:** The **Leave room** button was added, but it is now reported to do nothing; fix its behavior or remove it. The created-room Back action and code-entry improvements remain as implemented.
12. **Add host moderation** — Provide a way for the host to remove a player from a room when necessary. (39:52–40:01)

   > 🟡 **Follow-up required:** The host can remove a lobby player, but the removed player is incorrectly blocked from rejoining with the same username. Allow same-name rejoining while continuing to prevent simultaneous duplicate names.
13. **Make match completion and replay obvious** — Players were unsure who won, which team they were on, or who won an individual round. Display the player’s team, the winner, scores, and round results clearly. Use an immediately visible and accurately named action such as **Next Round** or **Play Again**; make the return-to-lobby option distinct. Investigate reports that rejoining/retrying sometimes took several minutes or initially failed. (10:30–11:20, 14:24–14:51, 27:37–28:00, 33:02–33:39, 35:49–35:57)

   > ✅ **Fixed.** Results show your team, win/loss, per-round winners and scores, with **PLAY AGAIN** (host rematch), **BACK TO LOBBY** and **MAIN MENU**. Rejoin now retries while the server clears an old connection, and failed rejoins explain why. Not reproduced: the "several minutes" retry report. Scores stay sealed until round 3, so per-round winners appear on the final screen.
14. **Add a short training/onboarding path** — Players said the in-game instructions were easy to miss and that they did not know the controls or their role. Add a brief, practical tutorial or training area that teaches movement, aiming, picking/placing stones, throwing, freezing, and unfreezing. Explain frisbee repositioning and relevant collision/obstacle behavior as well. Do not rely only on text that players may not read. (3:33–4:04, 36:51–37:41, 45:26–46:36)

   > ✅ **Fixed.** New **Training** card on the home screen ("Start here" until finished) with coached lessons for both roles: movement, pick-up/place, dodging, thawing, NUDGE, aiming, kicking and frisbee bounces.

### P1 — Gameplay balance and reliability

15. **Review freeze, team balance, and round pacing** — Feedback included concern that one player could freeze the opposing team too easily, that it could become difficult to stop the strikers, and that teams could be uneven. Review freeze duration/effect and the attack window. Allow teams to be balanced in the lobby and consider bots to fill uneven teams. (4:04–4:30, 9:06–10:18, 16:16–16:38, 20:33–20:59, 37:22–37:41)
16. **Check tower-building time** — Players said tower-building takes too long; verify the build duration and tune it if testing confirms it is excessive. (50:15–50:33)
17. **Make the number of frisbees configurable** *(Already implemented)* — Several players felt there were too many frisbees and suggested reducing the count (one suggestion was three). They also wanted to be able to adjust the count between matches. (47:55, 50:25–50:33, 53:10–53:18)

   > ✅ **Already implemented** (setting in Settings, applies next match).
18. **Add playtest analytics** — Log player activity and match duration, and track outcomes across players and matches so usability problems and persistent team advantages can be identified. (9:23–10:18, 28:31–28:39)
19. **Investigate reported stability and session issues** — One player reported their phone hanging and needing to restart before rejoining; another said the lobby did not open once. Players also described being returned to a home/lobby screen and one retry/rejoin taking several minutes. Check whether these were device-specific performance problems, user navigation choices, or game/session failures, then improve recovery and preserve room state where possible. (7:22–7:35, 10:26–11:20, 12:52, 35:49–35:57)

## Lower-priority polish and platform ideas

- **Mobile readability and fullscreen:** The mobile view felt tiny, and fullscreen was difficult to discover inside Settings. Improve scale/readability and make fullscreen easier to find. (25:17–25:38)
- **Audio volume control:** A player said the game audio was too loud; provide an obvious volume control and/or mute option. (5:27–5:39)
- **Running animation:** The running character animation looked like a nearly static pose; improve the leg/frame animation. (51:15–51:57)
- **Visual effect tuning:** The parallax background was liked overall, with a suggestion that it could be slightly subtler. (32:26–32:43)
- **More effective bot practice:** Single-player bots were described as too fast to interact with. Offer a slower/easier single-bot training mode, a one-versus-one bot mode, and optional bots in multiplayer for balancing teams. (36:51–37:41)
- **Controller support:** A participant suggested controller support for a desktop/Steam-style version, noting the game’s relatively simple movement and action inputs. This is a platform idea, not a confirmed requirement. (52:11–52:30)

## Suggested implementation order

1. Correct role assignment and role display.
2. Fix mobile controls/camera conflicts, support precise frisbee movement, and clarify which actions are available to each role.
3. Provide usable desktop keyboard controls and clean up touch-control overlays on desktop.
4. Fix username persistence and edit-on-icon behavior; simplify multiplayer joining.
5. Improve result, next-round, and replay screens; investigate retry/rejoin failures.
6. Add training, balance adjustments (including tower-building time), and analytics; investigate reported mobile stability; then address audio/readability polish and platform extensions.

## Additional requests (22 Dec, reviewer's voice note)

1. **Tower building time in minutes** — ✅ Fixed: 1 to 5 minutes, steps of 0.5 (so 2.5, 3.5 …), default 5. It is the round clock.
2. **Colour = role, not team** — ✅ Fixed: a team was a Striker in one round and a Defender in the next, in the same colour, which was confusing. Now **red = Strikers, blue = Defenders** in every round (players, minimap, role badge, countdown, matchup cards, round recap). Teams are named **Team A / Team B** (gold / teal in the lobby and final screen). The matchup screen shows the Strikers on the left and the Defenders on the right.
3. **Remove-player dialog** — ✅ Fixed: the extra sentences are gone; it shows the title, the player's name and **Cancel / Remove**. The dialog is smaller and restyled (alert badge, name pill).

## Further corrections (22 Dec, second pass)

1. **Building time as − / +** — ✅ Fixed: stepper with pips instead of a row of nine buttons.
2. **Code format** — ✅ Fixed: `ICE1234` (no hyphen); the join field shows ICE already and takes only the four digits.
3. **Settings look** — ✅ Fixed: restyled to match the game (gold frame, chunky buttons, score-style badges).

## Further corrections (22 Dec, third pass)

1. **Single-player bots too strong** — ✅ Fixed: human-pace bots (slower, pauses, miss sometimes).
2. **Training: teammate bot stood idle** — ✅ Fixed: it fetches stones / kicks frisbees too.
3. **Create game still showed `ICE-`** — ✅ Fixed (the screen strips the hyphen even from an old server).
4. **Phone: remove (×) mark hid the player** — ✅ Fixed: small corner badge.
5. **Phone: controls too small** — ✅ Fixed: bigger and more see-through.
