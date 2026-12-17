# Recent Playtest Fixes

**Updated:** 17 December 2026
**Coverage:** fixes made 16–17 December 2026, through the current `main` revision.

## 16 December — controls, visibility, practice, and sound

| Area | What changed | Why it helps |
|---|---|---|
| Arena view | The camera was adjusted to show more of the ground and keep the tower area visible. Players can pan by dragging empty space, jump around with the minimap, and recenter the view. | Players can follow play across the arena without losing the tower or their bearings. |
| Visual guidance | Frisbees now have clear ready, rolling, and dangerous states; danger rings, shot paths, target arrows, off-screen indicators, and a minimap help players read the action. Defenders can see their Striker targets. | Important objects and next actions are easier to spot, including on smaller screens. |
| Phone controls | The joystick floats under the player’s thumb. Defenders can drag the KICK control to aim. Help, sound, fullscreen, and leave controls were added to the in-game settings flow. | Touch controls are easier to use, and players can find guidance and settings without leaving the match. |
| ACTION input | Keeping a thumb down after picking up a stone can carry through to placing it. Very brief finger slips no longer cancel a hold; a short tap while carrying next to a frozen teammate drops the stone instead of starting a thaw. | Common mobile input habits are less likely to cause accidental actions or lost progress. |
| Frisbee play | Visible near-misses now count fairly, the softest Defender kick remains dangerous for a useful distance, and obstacles were moved/reduced to leave more open play space. | Hits and kicks feel more predictable, and frisbees are less likely to be blocked by scenery. |
| Practice | Added Striker and Defender practice against bots, with no match clock, step-by-step coaching, target arrows, and options to continue, switch roles, or practise again. | Players can learn either role without needing a full multiplayer match. |
| Sound and music | Added a full game soundscape: event effects, footsteps, ambient audio, music, and clearer match/event cues. Sound can be muted, and the app goes quiet in the background. | Actions are easier to understand and the arena feels more alive, while mute remains available. |
| Installable app | Added install support for fullscreen landscape play, app icons, and a service worker that caches larger assets and uses the network first for game code. | Players can install the game on supported devices and avoid repeatedly downloading art and audio. |

## 17 December — match flow and playtest polish

| Area | What changed | Why it helps |
|---|---|---|
| Frisbee visibility | Frisbees are gold instead of blue, with clear outlines and state markers. | They stand out against the blue ice and remain distinguishable by shape and state cues. |
| Background sound | The original ice visuals stay in place. The steady ambient breeze is softer and no longer has a constant crowd layer. | The background is quieter without changing gameplay cues. |
| Match settings | The Admin can choose 1–6 frisbees before a match; the default is 2. The setting is shared with everyone and changes made during a match apply to the next match. | Admins can tune the match without players seeing inconsistent settings. |
| Round recap | Each round recap shows standing stones, the longest time frozen, and the player credited with the most freezing time. Ties are shown together; recap data does not expose scores. | Players can understand the round’s key outcomes without revealing the match result early. |
| Freeze tracking | Frozen time stops when a player thaws or the round ends. Freeze credit goes to the Defender who last kicked the frisbee that caused the freeze, including after a bounce. | Recap awards reflect the actual play and time spent frozen. |
| Score reveal | Scores remain hidden during play and the first two recaps. After Round 3, the reveal shows each round’s points, team totals, and winner. | Players get a clear final ceremony without seeing unfinished scores. |
| Leaving and reconnecting | A brief disconnection gets an 8-second reconnect window, and rejoining during a recap restores it. An early deliberate leave is a score-free forfeit; after all three rounds are complete, earned scores still decide the winner. | Reloads and short network drops are less likely to spoil a match, and forfeits do not expose partial scores. |
| Tower feedback | Knocking down the tower shows a clear “TOWER DOWN!” cue instead of a confusing points pop-up. | Players receive clear feedback for an important event. |

## Verification

- `node tools/mechanics.mjs`: **99/99 rule checks passed**.
- `node tools/selftest.mjs 3`: bot simulation completed all three rounds and reached the final results phase.
- Browser test scripts for camera movement, touch controls, practice, frisbee settings, match recaps, visibility, sound, and PWA behavior are listed in `game/README.md`.
