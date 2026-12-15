// Shared by server and client. ALL tunable numbers live here (times in seconds, distances in world units).
export const C = {
  // ---- match flow ----
  ROUND_TIME: 300,        // round clock (5 minutes)
  INTRO: 4,               // round intro screen
  COUNTDOWN: 3,           // 3,2,1 GET READY
  NEXT_AUTO: 15,          // round-complete screen auto-advance
  SWITCH_WINDOW: 10,      // lobby team switch
  ROUNDS: 3,
  MIN_TEAM: 1, MAX_TEAM: 6,
  // ---- timings from doc ----
  FREEZE: 8, THAW: 1.5, SHIELD: 5, SHIELD_FLICKER: 1,
  PLACE: 1.0, TAKEOFF: 0.7, WRONG_FALL: 10, FINAL_STAND: 4, STUCK: 3,
  WARN_AT: 100, WEATHER_START: 90, WEATHER_END: 30, WARN_LEN: 5, CLEARED_SHOW: 3,
  // ---- points ----
  P_STONE: 10, P_TIME_PER: 4 /* +1 per 4s left */, P_FREEZE: 5, P_TOWER: 10, P_TOTAL_FREEZE: 30,
  // ---- world (centre of tower = 0,0; +y is towards the camera) ----
  AX: 20, AY_MIN: -13, AY_MAX: 15,        // big world (the camera shows only the area around you)
  CIRCLE_R: 6.0, RING_R: 2.1, TOWER_R: 0.75,
  PLACE_SLACK: 0.45, HOLD_SLACK: 0.9,      // place / take off: start range = RING_R + PLACE_SLACK, keep range while holding = RING_R + HOLD_SLACK
  // ---- movement ----
  SPEED: 5.2, SPEED_CARRY: 4.4, PLAYER_R: 0.32, REACH: 1.2, STICKY_SLOW: 0.5,
  // ---- frisbee ----
  FR_R: 0.3, KICK_MIN: 5.6, KICK_MAX: 14, CHARGE_T: 0.8, FRICTION: 3.0, FAST: 5.0, STRIKER_KICK: 10.5, KICK_REACH: 1.3,
  BOUNCE: 0.86,
  // ---- weather ----
  WIND_STONE: 0.55, WIND_FRISBEE: 1.0, PUDDLES: 14, PUDDLE_R: 1.7, PUDDLE_FRICTION: 2.6,
  // ---- network ----
  TICK: 60, SEND_EVERY: 2,
};
// Static obstacles (snow bushes and rocks). kind: 'b' bush / 'r' rock, v = sprite variant
export const OBSTACLES = [
  // around the big circle
  { x: -6.9, y: 0.7, r: 0.95, k: 'r', v: 1 },
  { x: -5.2, y: -5.0, r: 0.9, k: 'b', v: 3 },
  { x: 0.4, y: -6.0, r: 0.9, k: 'r', v: 3 },
  { x: 3.9, y: -5.0, r: 0.95, k: 'b', v: 1 },
  { x: 7.0, y: 1.8, r: 0.95, k: 'r', v: 1 },
  { x: 3.0, y: 7.0, r: 0.95, k: 'b', v: 3 },
  { x: -3.9, y: 1.6, r: 0.9, k: 'b', v: 2 },
  { x: -3.1, y: 2.5, r: 0.7, k: 'r', v: 2 },
  { x: -6.8, y: 6.2, r: 0.85, k: 'r', v: 3 },
  { x: 6.0, y: -2.6, r: 0.8, k: 'b', v: 2 },
  // the rest of the big world
  { x: -14.5, y: -7.5, r: 0.95, k: 'b', v: 1 },
  { x: -11.0, y: -2.8, r: 0.9, k: 'r', v: 2 },
  { x: -15.5, y: 3.5, r: 0.95, k: 'b', v: 3 },
  { x: -10.5, y: 9.5, r: 0.95, k: 'r', v: 1 },
  { x: -16.2, y: 11.0, r: 0.9, k: 'b', v: 2 },
  { x: -8.0, y: 12.5, r: 0.9, k: 'b', v: 1 },
  { x: -2.5, y: 11.5, r: 0.9, k: 'r', v: 3 },
  { x: -1.8, y: -9.5, r: 0.9, k: 'b', v: 2 },
  { x: -8.5, y: -9.2, r: 0.95, k: 'r', v: 1 },
  { x: -17.0, y: -1.5, r: 0.9, k: 'r', v: 3 },
  { x: 5.2, y: 11.8, r: 0.9, k: 'r', v: 2 },
  { x: 10.8, y: 8.9, r: 0.95, k: 'b', v: 3 },
  { x: 15.8, y: 11.5, r: 0.9, k: 'r', v: 1 },
  { x: 16.3, y: 4.2, r: 0.95, k: 'b', v: 1 },
  { x: 11.5, y: -1.2, r: 0.9, k: 'r', v: 3 },
  { x: 13.6, y: -6.4, r: 0.9, k: 'b', v: 2 },
  { x: 8.4, y: -9.6, r: 0.9, k: 'r', v: 2 },
  { x: 17.5, y: -9.5, r: 0.9, k: 'b', v: 3 },
  { x: 2.2, y: -11.0, r: 0.9, k: 'r', v: 1 },
  { x: -12.8, y: 5.6, r: 0.9, k: 'b', v: 1 },
];
export const RED = 'red', BLUE = 'blue';
export const TEAM_NAMES = { red: 'Red', blue: 'Blue' };
