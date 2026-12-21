# Senior review: filtered meeting points

Source: `generated/meeting-transcript.md`. This is an action-item extraction; the transcript is Tamil-English and some phrases appear mistranscribed, so confirm unclear wording against the recording before treating it as a final specification.

## Points to discuss with pros and cons

1. **In-game audio volume control on mobile — explicitly raised.** The game audio was too loud. Discuss whether to add an obvious in-game volume control or rely on the phone's hardware volume buttons, then decide whether to implement it.
2. **Frozen-player / stone interaction — likely raised for discussion.** The report says the nearby action defaults to “unfreeze,” while the player wanted to pick up the stone. The pros-and-cons instruction follows this discussion, so confirm whether the decision is about changing the button/action priority or keeping the current behavior.

## Proposed fixes or follow-up items

Check each against the current game first; drop items that are already implemented or are not actual issues. Prioritize the clear, valid fixes.

- Improve player-name entry persistence and editing behavior. **Confirm the exact text-box issue**; this portion of the transcript is unclear.
- Add host moderation, including the ability for a host to remove a player.
- Make match completion and replay actions obvious; support playing again in the next round.
- Add a short training/onboarding path for bowling.
- Review gameplay balance and reliability: round pacing, tower-building time, configurable frisbee count, player statistics/analytics, and reported stability/session issues.
- Review mobile readability.
- Consider running animations, visual effects, and desktop controller support.

## Senior's requested process

1. Check whether each reported issue is real and whether it is already fixed; remove invalid or completed items.
2. Fix clear, valid issues in priority order.
3. For uncertain items, gather pros and cons, then decide whether to implement them. Do not treat every suggestion as an automatic fix.

**Transcript caveat:** The phrase transcribed as “free stream” and a few name-entry details are unclear; verify them in the recording before creating tickets.
