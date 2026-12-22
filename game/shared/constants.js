// Shared by server and client. ALL tunable numbers live here (times in seconds, distances in world units).
export const C = {
  // ---- match flow ----
  ROUND_TIME: 300,        // round clock (5 minutes)
  INTRO: 4,               // separate Defender / Striker matchup screen
  COUNTDOWN: 6,           // 3, 2, 1 on the full arena, followed by flight and the landing hold
  OPENING_SCATTER: 2.1,  // time to follow all seven stones from the stack to the ground
  OPENING_SETTLE: 0.9,    // hold the seven landings in the wide shot before GO
  OPENING_SPREAD: 9.4,    // outer radius of the fixed tower shot's landings
  REJOIN_GRACE_MS: 8000,  // brief network loss is not an immediate forfeit
  NEXT_AUTO: 15,          // round-complete screen auto-advance
  ROUNDS: 3,
  MIN_TEAM: 1, MIN_TEAM_CAPACITY: 2, MAX_TEAM: 6, SOLO_TEAM_SIZE: 4,
  // ---- timings from doc ----
  FREEZE: 8, THAW: 1.5, SHIELD: 5, SHIELD_FLICKER: 1,
  BUILD_TIMES: [0, 0.5, 1, 2], BUILD_TIME_DEFAULT: 0,   // seconds to place one stone on the tower (a host setting). 0 = instant, one tap, as fast as picking up
  BUILD_MINUTES: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5], BUILD_MINUTES_DEFAULT: 5,   // the round clock = how long the Strikers get to build the tower (a host setting, in minutes)
  TAKEOFF: 0.7, WRONG_FALL: 10, FINAL_STAND: 4, STUCK: 3,
  // ---- points ----
  P_STONE: 10, P_TIME_PER: 4 /* +1 per 4s left */, P_FREEZE: 5, P_TOWER: 10, P_TOTAL_FREEZE: 30,
  // ---- world (centre of tower = 0,0; +y is towards the camera) ----
  AX: 20, AY_MIN: -13, AY_MAX: 15,        // big world (the camera shows only the area around you)
  CIRCLE_R: 6.0, RING_R: 2.1, TOWER_R: 0.75,
  PLACE_SLACK: 0.45, HOLD_SLACK: 0.9,      // place / take off: start range = RING_R + PLACE_SLACK, keep range while holding = RING_R + HOLD_SLACK
  // ---- movement ----
  SPEED: 5.8, SPEED_CARRY: 4.8, PLAYER_R: 0.3, REACH: 1.2,
  RAIN_SLOW: 0.7, STICKY_SLOW: 0.5,  // movement multipliers; puddles add extra drag
  STICKY_TRAIL: 3,                   // dry ground distance needed to shake off sticky rain or mud
  // ---- frisbee ----
  FRISBEES_DEFAULT: 2, FRISBEES_MIN: 1, FRISBEES_MAX: 6,
  FR_R: 0.3, KICK_MIN: 5.6, KICK_MAX: 14, CHARGE_T: 0.8, FRICTION: 3.0, FAST: 3.0, STRIKER_KICK: 10.5, KICK_REACH: 1.8,
  TAP_T: 0.3,   // KICK released before this = a short kick (tap); held longer = aim + charge a long kick
  NUDGE_SPEED: 2.8, NUDGE_REACH: 2.4,   // Defender NUDGE: a short, harmless push (about 1.3 units, always below the dangerous speed FAST) for lining a frisbee up; it reaches a little further than KICK so a thumb never has to be exact
  ALT_TAP: 0.22,         // a press shorter than this is a TAP; longer is a HOLD (pick up vs thaw, drop vs thaw)
  KICKABLE_SPEED: 2.5,   // below this speed a frisbee can be kicked again
  HIT_R: 0.7,             // base radius for dangerous frisbee contact with a Striker
  BOUNCE: 0.86,
  AIM_DEADZONE: 0.25, AIM_ASSIST_ANGLE: Math.PI / 18, AIM_ASSIST_SLACK: 0.65,
  // ---- weather ----
  WEATHER_WINDOWS: [{ start: 12, end: 24 }, { start: 36, end: 56 }], // seconds since play began
  WARN_LEN: 5, CLEARED_SHOW: 3,
  WIND_STONE: 0.55, WIND_FRISBEE: 1.0, PUDDLES: 14, PUDDLE_R: 1.7, PUDDLE_FRICTION: 2.6,
  // ---- network ----
  TICK: 60, SEND_EVERY: 2,
};
export const validFrisbeeCount = (count) => Number.isInteger(count) && count >= C.FRISBEES_MIN && count <= C.FRISBEES_MAX;
// Colour = role, everywhere on screen: Strikers are RED, Defenders are BLUE, whichever team they are on.
// (The team ids 'red' / 'blue' are only internal names for Team A / Team B.)
export const roleColour = (role, fallback = 'red') => (role === 'striker' ? 'red' : role === 'defender' ? 'blue' : fallback);
export const validBuildMinutes = (m) => C.BUILD_MINUTES.includes(m);
export const validBuildTime = (t) => C.BUILD_TIMES.includes(t);
export const validTeamCapacity = (max) => Number.isInteger(max) && max >= C.MIN_TEAM_CAPACITY && max <= C.MAX_TEAM;
export const JOB = { none: 0, pickup: 1, drop: 2, place: 3, takeoff: 4, thaw: 5 };
export const FRISBEE_HIT_R = C.HIT_R + 0.8 * C.FR_R; // world-space radius around the disc, tested against the Striker's feet
// Static obstacles (snow bushes and rocks). kind: 'b' bush / 'r' rock, v = sprite variant
export const OBSTACLES = [
  // Fewer and smaller than before: the area around the big circle (where the frisbees fly) is open; only two small rocks / bushes
  // stand at its edge and the rest are spread near the walls, so frisbees and players are rarely blocked.
  { x: -7.4, y: 0.9, r: 0.7, k: 'r', v: 1 },
  { x: 3.2, y: 7.6, r: 0.7, k: 'b', v: 3 },
  { x: -14.5, y: -7.5, r: 0.75, k: 'b', v: 1 },
  { x: -11.0, y: -2.8, r: 0.7, k: 'r', v: 2 },
  { x: -15.5, y: 3.5, r: 0.75, k: 'b', v: 3 },
  { x: -10.5, y: 9.5, r: 0.75, k: 'r', v: 1 },
  { x: -7.5, y: 12.4, r: 0.7, k: 'r', v: 3 },
  { x: 8.6, y: 10.2, r: 0.75, k: 'b', v: 3 },
  { x: 16.3, y: 4.2, r: 0.75, k: 'b', v: 1 },
  { x: 13.6, y: -6.4, r: 0.7, k: 'b', v: 2 },
  { x: 8.4, y: -9.6, r: 0.7, k: 'r', v: 2 },
  { x: -8.5, y: -9.2, r: 0.75, k: 'r', v: 1 },
  { x: 2.2, y: -11.5, r: 0.7, k: 'r', v: 1 },
];
export const RED = 'red', BLUE = 'blue';
export const TEAM_NAMES = { red: 'Red', blue: 'Blue' };
