// Shared by server and client. ALL tunable numbers live here (times in seconds, distances in world units).
export const C = {
  // ---- match flow ----
  ROUND_TIME: 150,        // round clock
  INTRO: 4,               // round intro screen
  COUNTDOWN: 3,           // 3,2,1 GET READY
  NEXT_AUTO: 15,          // round-complete screen auto-advance
  SWITCH_WINDOW: 10,      // lobby team switch
  ROUNDS: 3,
  MIN_TEAM: 1, MAX_TEAM: 6,
  // ---- timings from doc ----
  FREEZE: 8, THAW: 1.5, SHIELD: 5, SHIELD_FLICKER: 1,
  PLACE: 1.0, TAKEOFF: 0.7, WRONG_FALL: 10, FINAL_STAND: 4, STUCK: 3,
  WARN_AT: 50, WEATHER_START: 45, WEATHER_END: 15, WARN_LEN: 5, CLEARED_SHOW: 3,
  // ---- points ----
  P_STONE: 10, P_TIME_PER: 2 /* +1 per 2s left */, P_FREEZE: 5, P_TOWER: 10, P_TOTAL_FREEZE: 30,
  // ---- world (centre of tower = 0,0; +y is towards the camera) ----
  AX: 9.2, AY_MIN: -6.3, AY_MAX: 8.8,
  CIRCLE_R: 6.0, RING_R: 2.1, TOWER_R: 0.75,
  // ---- movement ----
  SPEED: 4.6, SPEED_CARRY: 3.9, PLAYER_R: 0.45, REACH: 1.35, STICKY_SLOW: 0.5,
  // ---- frisbee ----
  FR_R: 0.38, KICK_MIN: 5.6, KICK_MAX: 14, CHARGE_T: 0.8, FRICTION: 3.0, FAST: 5.0, STRIKER_KICK: 10.5, KICK_REACH: 1.5,
  BOUNCE: 0.86,
  // ---- weather ----
  WIND_STONE: 1.1, WIND_FRISBEE: 1.9, PUDDLES: 7, PUDDLE_R: 1.7, PUDDLE_FRICTION: 2.6,
  // ---- network ----
  TICK: 60, SEND_EVERY: 2,
};
// Static obstacles (snow bushes and rocks). kind: 'b' bush / 'r' rock, v = sprite variant
export const OBSTACLES = [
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
];
export const RED = 'red', BLUE = 'blue';
export const TEAM_NAMES = { red: 'Red', blue: 'Blue' };
