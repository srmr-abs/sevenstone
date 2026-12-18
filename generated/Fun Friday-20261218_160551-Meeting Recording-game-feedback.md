# Game Feedback — Fun Friday Playtest

**Source:** `Fun Friday-20261218_160551-Meeting Recording-transcript.md`  
**Coverage:** Feedback and actionable observations from the approximately 54-minute playtest.  
**Note:** Feedback was given in mixed Tamil and English. The points below are consolidated and paraphrased in English; timestamps refer to the source transcript. Speaker labels are automatic and are not treated as verified identities.

## Executive summary

The clearest blocker is that players struggled to understand their role and operate the game—especially on mobile. The most repeated concerns were confusing/small controls, camera movement interfering with touch input, unclear or inconsistent role indicators, and awkward hold-based interactions. Multiplayer onboarding and replay flow also need attention: names are requested or lost more than once, lobby actions are confusing, and match outcomes/replay options are not obvious enough.

## Highest-priority fixes

### P0 — Gameplay blockers and control clarity

1. **Fix and clarify team roles** — Players saw themselves or their team labeled as strikers while being expected to build, and some players took a long time to work out whether they were defenders or builders. Ensure role assignment, team color, on-screen role text, and available actions always agree. Show the role clearly at match start and during play. (17:17–17:51, 22:35–22:38, 42:23–42:29, 49:22–49:39)
2. **Redesign mobile movement and camera input** — Players found movement and aiming difficult; the controls felt too small/low, and touching or moving a finger away from the controls could move the camera instead. Enlarge and clearly separate the movement/action area from camera input. Consider restricting camera swipe to a dedicated upper-screen area or using a player-follow camera, and offer zoom-out. (6:07–6:35, 7:22–7:53, 24:40–25:06, 43:24–44:43, 46:08–46:22)
3. **Make desktop controls independent of a mouse** — Desktop players asked how to aim while kicking and wanted keyboard-based aiming/redirecting rather than being forced to use the mouse or only eight fixed movement directions. Provide clear, dedicated desktop controls, including flexible directional aiming. Let desktop players hide mobile/touch control overlays. (2:10–2:38, 3:11–3:28, 25:41–26:33, 29:39–29:49)
4. **Separate or disambiguate nearby actions** — The same interaction button was reported to unfreeze a nearby teammate instead of picking up a nearby stone. Give unfreeze and pick-up distinct, predictable actions, or make context selection explicit so the intended action can be chosen. Also show when an action is unavailable to a role rather than leaving its availability unclear. (24:12–24:34, 47:18–47:39)
5. **Simplify hold-based actions** — Players found long-pressing to pick up, place, or throw stones slow and confusing; some said they could not aim or place reliably. Make the interaction feedback clear and consider a quicker tap/hold flow or adjustable hold duration. Explain charging/placement in the controls. (3:33–4:04, 21:16–21:25, 48:33–48:57, 52:50–53:02)

### P1 — Multiplayer flow and match understanding

6. **Improve player-name entry and persistence** — Players were asked to edit their name in multiple places, and names appeared to reset after leaving/rejoining. Persist the chosen name for the session (and make the persistence behavior clear), avoid duplicate prompts, and show the player’s name after joining. Make the name field editable only through an obvious edit action; on mobile, ensure the keyboard appears at the right time. (12:12–13:35, 40:01–40:34, 41:18–41:32)
7. **Prevent duplicate player names** — The playtest explicitly raised duplicate usernames as a lobby problem. Reject a name already in use and explain that the name is taken; consider a clear device/player identifier where needed. (38:45–39:29)
8. **Make lobby and room controls clearer** — Improve discoverability of how to leave a room, return to the lobby, and create or join a game. Review the placement and appearance of the low-positioned Create Game button to reduce accidental taps. Simplify or clarify the room-code format, and ensure the displayed/copied code matches what joiners should enter. (12:12–13:59, 14:24–15:04)
9. **Add host moderation** — Provide a way for the host to remove a player from a room when necessary. (39:52–40:01)
10. **Make match completion and replay obvious** — Players were unsure who won, which team they were on, or who won an individual round. Display the player’s team, the winner, scores, and round results clearly. Use an immediately visible and accurately named action such as **Next Round** or **Play Again**; make the return-to-lobby option distinct. Investigate reports that rejoining/retrying sometimes took several minutes or initially failed. (10:30–11:20, 14:24–14:51, 27:37–28:00, 33:02–33:39, 35:49–35:57)
11. **Add a short training/onboarding path** — Players said the in-game instructions were easy to miss and that they did not know the controls or their role. Add a brief, practical tutorial or training area that teaches movement, aiming, picking/placing stones, throwing, freezing, and unfreezing. Do not rely only on text that players may not read. (3:33–4:04, 36:51–37:41)

### P1 — Gameplay balance and reliability

12. **Review freeze and team balance** — Feedback included concern that one player could freeze the opposing team too easily, that it could become difficult to stop the strikers, and that teams could be uneven. Review freeze duration/effect and team balance; allow teams to be balanced in the lobby. Consider bots to fill uneven teams. (4:04–4:30, 9:06–10:18, 16:16–16:38, 20:33–20:59, 37:22–37:41)
13. **Make the number of frisbees configurable** — Several players felt there were too many frisbees and suggested reducing the count (one suggestion was three). They also wanted to be able to adjust the count between matches. (47:55, 50:25–50:33, 53:10–53:18)
14. **Add playtest analytics** — Log player activity and match duration, and track outcomes across players and matches so usability problems and persistent team advantages can be identified. (9:23–10:18, 28:31–28:39)
15. **Investigate reported connection/session issues** — Players described being returned to a home/lobby screen and one retry/rejoin taking several minutes. Confirm whether these were user navigation choices or game/session failures, then improve recovery and preserve room state where possible. (10:26–11:20, 35:49–35:57)

## Lower-priority polish and platform ideas

- **Mobile readability and fullscreen:** The mobile view felt tiny, and fullscreen was difficult to discover inside Settings. Improve scale/readability and make fullscreen easier to find. (25:17–25:38)
- **Running animation:** The running character animation looked like a nearly static pose; improve the leg/frame animation. (51:15–51:57)
- **Visual effect tuning:** The parallax background was liked overall, with a suggestion that it could be slightly subtler. (32:26–32:43)
- **More effective bot practice:** Single-player bots were described as too fast to interact with. Offer a slower/easier single-bot training mode, a one-versus-one bot mode, and optional bots in multiplayer for balancing teams. (36:51–37:41)
- **Controller support:** A participant suggested controller support for a desktop/Steam-style version, noting the game’s relatively simple movement and action inputs. This is a platform idea, not a confirmed requirement. (52:11–52:30)

## Suggested implementation order

1. Correct role assignment and role display.
2. Fix mobile controls/camera conflicts and clarify the core interactions.
3. Provide usable desktop keyboard controls and clean up touch-control overlays on desktop.
4. Fix name persistence/duplicate handling and simplify multiplayer joining.
5. Improve result, next-round, and replay screens; investigate retry/rejoin failures.
6. Add training, balance adjustments, and analytics; then address polish and platform extensions.
