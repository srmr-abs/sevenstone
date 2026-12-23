// Lobby / join / rejoin rules over real WebSockets. node tools/nettest.mjs [port]
import WebSocket from 'ws';
const port = process.argv[2] || 3105;
let fails = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fails++; console.log('FAIL:', msg); } else console.log('ok  :', msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function client() {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); const c = { ws, msgs: [], last: {} };
  ws.on('message', (d) => { const m = JSON.parse(d); c.msgs.push(m); c.last[m.t] = m; });
  c.send = (o) => ws.send(JSON.stringify(o));
  c.open = new Promise((r) => ws.on('open', r));
  c.next = async (t, ms = 3000) => { const t0 = Date.now(); const from = c.msgs.length; while (Date.now() - t0 < ms) { const m = c.msgs.slice(from).find((x) => x.t === t); if (m) return m; await wait(30); } return null; };
  return c;
}
const A = client(); await A.open;
A.send({ t: 'create', name: 'Admin' }); const cr = await A.next('created'); ok(/^ICE\d{4}$/.test(cr.code), 'create gives one code like ICE1234, no hyphen (' + cr.code + ')');
const code = cr.code;
A.send({ t: 'join', name: 'Admin', code }); const ja = await A.next('joined'); ok(ja && ja.admin, 'Admin joins with the same name and code');
const mk = async (name, c2 = code) => { const c = client(); await c.open; c.send({ t: 'join', name, code: c2 }); return c; };
const W = await mk('Wrong', 'ICE0000'); const e1 = await W.next('error'); ok(e1 && e1.msg === 'No room with that code', 'wrong code is rejected');
const D = await mk('admin'); const e2 = await D.next('error'); ok(e2 && e2.msg === 'That tag is already taken', '"That tag is already taken" for a duplicate username (case-insensitive)');
const P = []; for (const nm of ['P1', 'P2', 'P3']) { const c = await mk(nm); await c.next('joined'); P.push(c); }
await wait(300);
let L = A.last.lobby; const cnt = (t) => L.players.filter((p) => p.team === t).length;
ok(L.players.length === 4, '4 players in the lobby'); ok(Math.abs(cnt('red') - cnt('blue')) <= 0, 'auto-assign keeps teams balanced (2 and 2)');
ok(L.frisbeeCount === 2, 'new room announces the default of two frisbees');
P[0].send({ t: 'frisbeeCount', count: 5 });
const forbidden = await P[0].next('error');
ok(forbidden?.field === 'frisbeeCount' && A.last.lobby.frisbeeCount === 2, 'a guest cannot change the count over WebSockets');
A.send({ t: 'frisbeeCount', count: 4 }); await A.next('lobby');
ok([A, ...P].every((c) => c.last.lobby?.frisbeeCount === 4), 'host frisbee settings propagate to all lobby clients');
P[0].send({ t: 'teamLimits', min: 1, max: 4 });
const limitsForbidden = await P[0].next('error');
ok(limitsForbidden?.field === 'teamLimits', 'guests cannot set team limits over WebSockets');
for (const [min, max] of [[2, 5], [1, 1], [1, 7]]) {
  A.send({ t: 'teamLimits', min, max }); const rejected = await A.next('error');
  ok(rejected?.field === 'teamLimits' && A.last.lobby?.max === 6, `invalid limits ${min}/${max} are rejected by the server`);
}
A.send({ t: 'teamLimits', min: 1, max: 2 }); await A.next('lobby');
ok([A, ...P].every((c) => c.last.lobby?.min === 1 && c.last.lobby?.max === 2), 'the updated capacity propagates without changing the fixed minimum');
const Extra = await mk('Extra');
const full = await Extra.next('error');
ok(full?.field === 'code' && full.msg === 'Room is full', 'joining a lobby at its configured cap is rejected');
A.send({ t: 'start' }); const custom = await A.next('s');
ok(custom?.fr.length === 4, 'the configured count appears in the match snapshot');
// a fresh room to test the minimum + uneven teams
const B0 = client(); await B0.open; B0.send({ t: 'create', name: 'Boss' }); const cr2 = await B0.next('created'); B0.send({ t: 'join', name: 'Boss', code: cr2.code }); await B0.next('joined');
B0.send({ t: 'start' }); const er = await B0.next('error'); ok(er && /at least 1 player/.test(er.msg), 'start refused with an empty team: "Each team needs at least 1 player"');
const B1 = await mk('Q1', cr2.code); await B1.next('joined'); await wait(200);
const B2 = await mk('Q2', cr2.code); await B2.next('joined'); const B3 = await mk('Q3', cr2.code); await B3.next('joined'); await wait(300);
// Make teams uneven 2 v 3 and verify switching has no time limit.
let L2 = B0.last.lobby; const red = L2.players.filter((p) => p.team === 'red').length, blue = L2.players.filter((p) => p.team === 'blue').length;
ok(red + blue === 4, 'four players');
const B4 = await mk('Q4', cr2.code); await B4.next('joined'); await wait(200); L2 = B0.last.lobby;
const r5 = L2.players.filter((p) => p.team === 'red').length; ok(L2.players.length === 5, 'five players, teams ' + r5 + ' / ' + (5 - r5));
ok(r5 === 2 || r5 === 3, 'uneven teams (2 v 3) are allowed from the start');
const original = L2.players.find((p) => p.name === 'Q4').team;
B4.send({ t: 'switch' }); const switched = await B4.next('lobby');
ok(switched && switched.players.find((p) => p.name === 'Q4').team !== original, 'SWITCH TEAM works on joining');
await wait(10200); B4.send({ t: 'switch' }); const lateSwitch = await B4.next('lobby');
ok(lateSwitch?.players.find((p) => p.name === 'Q4').team === original, 'SWITCH TEAM still works after the old 10 s limit');
// start 2 v 3 or 3 v 2
B0.send({ t: 'start' }); const intro = await B0.next('intro'); ok(!!intro && intro.counts.red + intro.counts.blue === 5, `match starts with uneven teams ${intro && intro.counts.red} v ${intro && intro.counts.blue}`);
ok(intro.roles.red !== intro.roles.blue, 'one team Strikers, the other Defenders');
const snap = await B0.next('s'); ok(!!snap && snap.p.length === 5, 'snapshots stream to every player');
ok(snap?.fr.length === 2, 'another room still starts with the default count');
B4.send({ t: 'switch' }); const running = await B4.next('s');
ok(running?.p.find((p) => p.n === 'Q4').tm === original, 'switching teams is not allowed once the match starts');
// late joiner
const Late = await mk('Late', cr2.code); const el = await Late.next('error'); ok(el && el.msg === 'Match already underway', 'cannot join a running game with a new name');
// leave and come back
const q2team = (B0.last.s || snap).p.find((p) => p.n === 'Q2').tm; B2.ws.close(); await wait(400);
const s2 = B0.last.s; ok(s2.p.find((p) => p.n === 'Q2').on === 0, 'a player who leaves is marked away, game does not stop');
const Dup = await mk('Q2', cr2.code); await wait(200); // same username + same code => back in his own team
const jd = Dup.last.joined; ok(jd && jd.team === q2team, 'player returns to his own team with the same username and code');
await wait(300); ok(Dup.msgs.some((m) => m.t === 's'), 'returning player receives the live game');
const Dup2 = await mk('Q2', cr2.code); const e3 = await Dup2.next('error'); ok(e3 && e3.msg === 'That tag is already taken', 'cannot take a username that is in use');
// whole team leaves => other team wins
const byTeam = (t) => [B0, B1, B2 && Dup, B3, B4].filter(Boolean);
const snap2 = B0.last.s; const mineTeam = snap2.p.find((p) => p.n === 'Boss').tm; const clients = { Boss: B0, Q1: B1, Q2: Dup, Q3: B3, Q4: B4 };
for (const p of snap2.p) if (p.tm !== mineTeam) clients[p.n].send({ t: 'leave' });
const fin = await B0.next('final', 4000); ok(fin && fin.winner === mineTeam && fin.why === 'team-left' && fin.totals === null && fin.rounds.length === 0, 'if a whole team leaves, the other team wins by forfeit without scores');

// ---- playtest feedback: short codes, host moderation
{
  const H = client(); await H.open; H.send({ t: 'create', name: 'Hosty' }); const c3 = await H.next('created'); H.send({ t: 'join', name: 'Hosty', code: c3.code }); await H.next('joined');
  const digits = c3.code.slice(3), G = client(); await G.open;
  G.send({ t: 'join', name: 'Gus', code: digits }); const gj = await G.next('joined');
  ok(!!gj && gj.code === c3.code, 'joining with just the 4 digits works and lands in the same room');
  const G2 = client(); await G2.open; G2.send({ t: 'join', name: 'Gina', code: c3.code.toLowerCase().replace('-', ' ') }); ok(!!(await G2.next('joined')), '"ice 1234" style codes are accepted');
  G.send({ t: 'kick', name: 'Gina' }); await wait(200); ok(H.last.lobby.players.some((p) => p.name === 'Gina'), 'a guest cannot remove players');
  H.send({ t: 'kick', name: 'Gina' }); const kicked = await G2.next('kicked');
  ok(!!kicked && !H.last.lobby.players.some((p) => p.name === 'Gina'), 'the host can remove a player; they are told they were removed');
  const G3 = client(); await G3.open; G3.send({ t: 'join', name: 'gina', code: c3.code }); const back = await G3.next('joined');
  ok(back?.you === 'gina' && H.last.lobby.players.some((p) => p.name === 'gina'), 'a removed player can join again with the same name');
  const G4 = client(); await G4.open; G4.send({ t: 'join', name: 'GINA', code: c3.code }); const dup = await G4.next('error');
  ok(dup?.field === 'name' && /already/.test(dup.msg), 'two active players still cannot share a name');
  H.send({ t: 'start' }); await H.next('intro');
  await wait(300);
  const late = client(); await late.open; late.send({ t: 'join', name: 'Lena', code: c3.code }); ok((await late.next('error'))?.msg === 'Match already underway', 'a new name still cannot join a running match');
}
console.log(`\n${n - fails}/${n} checks passed`); process.exit(fails ? 1 : 0);
