# Seven Stone Assets

All assets are **SVG** (sharp at any size, easy to load in Phaser or HTML). Open `preview.html` in a browser to see all of them, and `screens.html` to see the game screens built from them.

These assets follow `doc/Seven_Stone_Simple_Story.md`.

- Style: simple, flat colours, 3/4 (balcony) view, drawn at **1 image pixel = 1 game unit**.
- The floor is **smooth** (polished), so frisbees slide on it. There is no grass and no ice floor.
- Team A = **Red + triangle**. Team B = **Blue + square**. (Shape and colour, so colour-blind players can tell them apart.)
- Stones: biggest = **7** (tower base), smallest = **1** (tower top). Every stone image has its bottom-centre as the stand point, so to stack, draw each one a little higher than the one below.
- Frozen state: use `player_*_frozen`, or draw `ice_block` over the normal player.
- Progress rings (thaw 1.5 s, place 1 s, tower complete 3 s) are drawn in code on top of the ring images.
- Defenders **kick** frisbees (hold to aim and charge). There is no throw button, no coin toss, no shield pickup and no night hurdle any more. The weather is **Cross Wind** and **Sticky Rain** (Sticky Rain replaces Mud). Each lasts 30 seconds, then it disappears.
- To change a colour or size, edit `generate_assets.py` and run: `python3 generate_assets.py .` from this folder. This also rewrites this README, `manifest.json` and `preview.html`.


## players

| File | Size | What it is for |
|---|---|---|
| `players/player_red.svg` | 64×64 | Team A (Red, triangle) player. Same sprite for Striker and Defender. |
| `players/player_red_frozen.svg` | 64×64 | Team A (Red, triangle) frozen: player inside an ice block. |
| `players/player_blue.svg` | 64×64 | Team B (Blue, square) player. Same sprite for Striker and Defender. |
| `players/player_blue_frozen.svg` | 64×64 | Team B (Blue, square) frozen: player inside an ice block. |

## stones

| File | Size | What it is for |
|---|---|---|
| `stones/stone_1.svg` | 64×64 | Stone number 1. Smallest, tower top. Bottom-centre of the image is the stand point, so stack by moving each one up. |
| `stones/stone_2.svg` | 64×64 | Stone number 2. Middle size. Bottom-centre of the image is the stand point, so stack by moving each one up. |
| `stones/stone_3.svg` | 64×64 | Stone number 3. Middle size. Bottom-centre of the image is the stand point, so stack by moving each one up. |
| `stones/stone_4.svg` | 64×64 | Stone number 4. Middle size. Bottom-centre of the image is the stand point, so stack by moving each one up. |
| `stones/stone_5.svg` | 64×64 | Stone number 5. Middle size. Bottom-centre of the image is the stand point, so stack by moving each one up. |
| `stones/stone_6.svg` | 64×64 | Stone number 6. Middle size. Bottom-centre of the image is the stand point, so stack by moving each one up. |
| `stones/stone_7.svg` | 64×64 | Stone number 7. Biggest, tower base. Bottom-centre of the image is the stand point, so stack by moving each one up. |

## items

| File | Size | What it is for |
|---|---|---|
| `items/frisbee_ice.svg` | 48×48 | Ice frisbee. Lies on the smooth floor and slides when a Defender kicks it. Only a FAST frisbee freezes a Striker or knocks the tower down. |
| `items/frisbee_spawn_marker.svg` | 64×64 | Ground marker where a frisbee lies at the start of a round. |

## tower

| File | Size | What it is for |
|---|---|---|
| `tower/tower_pad.svg` | 112×96 | Round stone platform under the tower. Stone 7 stands on it. |
| `tower/guard_circle.svg` | 208×208 | Tower circle (radius 100). Strikers build inside it; Defenders cannot step in. |

## effects

| File | Size | What it is for |
|---|---|---|
| `effects/ice_block.svg` | 64×64 | Ice block drawn over a frozen player (use when you want to tint the normal sprite in code). |
| `effects/thaw_ring_track.svg` | 88×88 | Empty ring around frozen player. Draw the blue progress arc (colour #29B6F6) on top in code while thawing. |
| `effects/shield_bubble.svg` | 64×64 | Bubble around a player for the 2 safe seconds after a thaw. |
| `effects/hit_burst.svg` | 96×96 | Ice crystal burst. Play for 0.3 s when a frisbee hits a player. |
| `effects/stone_drop_dust.svg` | 64×48 | Dust puff when a stone drops or the tower loses a stone. |
| `effects/wobble_warning.svg` | 48×48 | Red warning above a tower that has a wrong stone (it wobbles at once). |
| `effects/tower_complete_ring.svg` | 128×128 | Ring around the tower for the 3-second hold when all 7 stones are in order. Show it filling in code. |
| `effects/aim_dot.svg` | 24×24 | One dot of the aim line. Repeat along the kick path, up to the first wall bounce. |
| `effects/aim_arrow.svg` | 40×40 | Arrow head at the end of the aim line (points right, rotate in code). |
| `effects/target_x.svg` | 40×40 | Marker where the aim line meets the first wall (the bounce point). |
| `effects/tower_red_border.svg` | 160×120 | Red border around the tower. Shows 20 seconds after a wrong stone is placed. Strikers can then take stones off. |

## hurdles

| File | Size | What it is for |
|---|---|---|
| `hurdles/wind_arrow.svg` | 120×56 | Strong wind arrow (a strong wind knocks down a wobbly tower). Points right, rotate to the wind direction. |
| `hurdles/sticky_puddle.svg` | 220×220 | Sticky rain puddle (radius ~110). Slows everyone inside to half speed. Draw it flattened (scale Y ~0.55) on the floor. |
| `hurdles/rain_drop.svg` | 24×36 | One falling drop of sticky rain. |
| `hurdles/rain_cloud.svg` | 200×110 | Rain cloud above the arena while Sticky Rain is active. |

## arena

| File | Size | What it is for |
|---|---|---|
| `arena/ground_tile.svg` | 128×128 | Smooth polished floor. Repeat as a tile. Things slide on it. |
| `arena/wall_tile.svg` | 64×64 | Arena wall. Repeat along the edges. |
| `arena/start_zone_red.svg` | 240×96 | Start area for Team A (Red, triangle). |
| `arena/start_zone_blue.svg` | 240×96 | Start area for Team B (Blue, square). |

## ui

| File | Size | What it is for |
|---|---|---|
| `ui/icon_team_red.svg` | 48×48 | Team icon for scoreboard and names: Team A (Red, triangle). |
| `ui/icon_team_blue.svg` | 48×48 | Team icon for scoreboard and names: Team B (Blue, square). |
| `ui/icon_role_striker.svg` | 48×48 | Role icon: Striker (builds the tower). |
| `ui/icon_role_defender.svg` | 48×48 | Role icon: Defender (kicks ice frisbees). |
| `ui/btn_action.svg` | 112×112 | Action button (hand icon): pick up, place, take off, thaw. Mobile, Striker only. |
| `ui/btn_kick.svg` | 112×112 | Kick button (frisbee with speed lines). Hold to aim and charge, let go to kick. Mobile, Defender only. |
| `ui/joystick_base.svg` | 160×160 | Joystick outer ring (mobile). |
| `ui/joystick_knob.svg` | 72×72 | Joystick knob (mobile). |
| `ui/icon_timer.svg` | 48×48 | Round timer icon. |
| `ui/icon_frozen.svg` | 48×48 | Snowflake: frozen status. |
| `ui/icon_shield.svg` | 48×48 | Safe status icon: 2 seconds of safety after a thaw. |
| `ui/icon_ping_frisbee.svg` | 48×48 | Ping: 'Frisbee here'. |
| `ui/icon_ping_tower.svg` | 48×48 | Ping: 'Tower'. |
| `ui/icon_ping_help.svg` | 48×48 | Ping: 'Need help'. |
| `ui/icon_hurdle_wind.svg` | 48×48 | Warning: strong wind (knocks down a wobbly tower). |
| `ui/icon_trophy.svg` | 48×48 | Winner icon. |
| `ui/icon_crown.svg` | 48×48 | Host (Admin) badge. |
| `ui/icon_lock.svg` | 48×48 | Lock: team is locked / score is hidden. |
| `ui/icon_wifi_off.svg` | 48×48 | Player left the game (can come back). |
| `ui/icon_swap.svg` | 48×48 | Switch team. |
| `ui/icon_hurdle_sticky.svg` | 48×48 | Weather: Sticky Rain (slows everyone inside the puddles). |
