// Seven Stone server: static files + WebSocket game rooms.
import http from 'http';
import { randomUUID } from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { C } from '../shared/constants.js';
import { aimFromInput } from '../shared/frisbee.js';
import { Room } from './room.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const SPEED = Math.max(1, Math.floor(Number(process.env.SS_SPEED) || 1));   // test only: simulate faster than real time
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (url === '/') url = '/index.html';
  let file = url.startsWith('/shared/') ? path.join(ROOT, url) : path.join(ROOT, 'public', url);
  if (!file.startsWith(ROOT) || file.includes('..')) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' || ext === '.webmanifest' ? 'no-cache' : 'public, max-age=3600' });
    res.end(data);
  });
});

const rooms = new Map();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: false });   // small messages are sent at once, never packed

const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
const validName = (s) => s.length >= 1 && /^[\p{L}\p{N}_ \-.]+$/u.test(s);
const newCode = () => { for (;;) { const c = 'ICE' + String(1000 + Math.floor(Math.random() * 9000)); if (!rooms.has(c)) return c; } };
// Joiners may type "1234", "ice1234" or "ice 1234": all mean ICE1234 (the older "ICE-1234" form is accepted too).
const normCode = (s) => {
  const raw = String(s ?? '').trim().toUpperCase(), m = /^(?:ICE)?(\d{4})$/.exec(raw.replace(/[^A-Z0-9]/g, ''));
  return m ? 'ICE' + m[1] : raw;
};
const err = (ws, msg, field) => ws.send(JSON.stringify({ t: 'error', msg, field }));

function attachPlayer(ws, r, p) {
  p.ws = ws; p.connected = true; p.awayUntil = 0;
  ws.player = p; ws.room = r;
  const room = r.solo ? { soloId: r.code } : { code: r.code };
  ws.send(JSON.stringify({ t: 'joined', ...room, you: p.name, admin: p.admin, team: p.team, phase: r.phase, practice: r.practice }));
  if (r.phase === 'lobby') return r.sendLobby();
  ws.send(JSON.stringify(r.settingsMsg()));
  if (r.phase === 'final') return ws.send(JSON.stringify(r.final));
  if (r.phase === 'intro' && r.introMsg) ws.send(JSON.stringify(r.introMsg));
  if (r.phase === 'roundEnd' && r.roundEndMsg) ws.send(JSON.stringify({ ...r.roundEndMsg, ready: p.ready, left: r.phaseT }));
  if (r.w) ws.send(JSON.stringify(r.snapshot()));
}

wss.on('connection', (ws, req) => {
  try { req.socket.setNoDelay(true); } catch { }       // no waiting: send every small packet immediately
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const p = ws.player, room = ws.room;
    switch (m.t) {
      case 'create': {
        const name = cleanName(m.name);
        if (!validName(name)) return err(ws, 'Pick a player tag first', 'name');
        const r = new Room(newCode(), m); rooms.set(r.code, r);
        r.addPlayer(name, { admin: true });
        ws.send(JSON.stringify({ t: 'created', code: r.code, name }));
        break;
      }
      case 'solo': {
        if (room) return err(ws, 'Finish or leave your current match before starting another.', 'solo');
        const r = new Room(randomUUID(), { frisbeeCount: m.frisbeeCount, buildTime: m.buildTime, buildMinutes: m.buildMinutes }); rooms.set(r.code, r);
        const human = r.addPlayer('You', { admin: true }); human.connected = true;
        r.startSolo(human);
        attachPlayer(ws, r, human);
        break;
      }
      case 'resumeSolo': {
        if (room) return;
        const r = rooms.get(m.id);
        if (!r?.solo || r.admin.connected) return err(ws, 'Your solo match has ended. Start a fresh one.');
        attachPlayer(ws, r, r.admin);
        break;
      }
      case 'practice': {                                  // legacy single-role lesson
        if (ws.room) return;
        const name = cleanName(m.name);
        if (!validName(name)) return err(ws, 'Pick a player tag first', 'name');
        const role = m.role === 'defender' ? 'defender' : 'striker';
        let code; do code = 'PRACTICE-' + (1000 + Math.floor(Math.random() * 9000)); while (rooms.has(code));
        const r = new Room(code); rooms.set(code, r);
        const pl = r.addPlayer(name, { admin: true }); pl.ws = ws; pl.connected = true; pl.joinedAt = Date.now();
        ws.player = pl; ws.room = r;
        r.startPractice(pl, role);
        ws.send(JSON.stringify({ t: 'joined', you: pl.name, code: r.code, admin: true, team: pl.team, phase: r.phase, practice: role }));
        break;
      }
      case 'join': {
        const name = cleanName(m.name), code = normCode(m.code);
        if (!validName(name)) return err(ws, 'Pick a player tag first', 'name');
        const r = rooms.get(code);
        if (!r || r.solo) return err(ws, 'No room with that code', 'code');
        let pl = r.players.get(name.toLowerCase());
        if (pl) {
          if (pl.connected || pl.bot) return err(ws, 'That tag is already taken', 'name');
          if (r.phase === 'lobby' && !r.returnToLobby(pl)) return err(ws, 'Room is full', 'code');
          if (!pl.joinedAt) pl.joinedAt = Date.now();     // the Admin's first join
        } else {
          if (r.phase === 'final') return err(ws, 'That match just wrapped up. Ask the host to reopen the lobby, then jump back in.', 'code');
          if (r.phase !== 'lobby') return err(ws, 'Match already underway', 'code');
          pl = r.addPlayer(name);
          if (!pl) return err(ws, 'Room is full', 'code');
          pl.joinedAt = Date.now();
        }
        attachPlayer(ws, r, pl);
        break;
      }
      case 'switch': if (p) room.switchTeam(p); break;
      case 'frisbeeCount': if (p) room.setFrisbeeCount(p, m.count); break;
      case 'buildMinutes': if (p) room.setBuildMinutes(p, m.minutes); break;
      case 'buildTime': if (p) room.setBuildTime(p, m.seconds); break;
      case 'teamLimits': if (p) room.setTeamLimits(p, m.min, m.max); break;
      case 'start': if (p) room.tryStart(p); break;
      case 'in': if (p && room.phase === 'playing') {
        const f = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
        const act = !!m.act, kick = !!m.kick;
        if (act && !p.input.act) p.actLatch = true;        // remember a press even if it is released before the next tick
        if (kick && !p.input.kick) { p.kickLatch = true; p.kickAim = null; }
        const mx = f(m.mx), my = f(m.my);
        if (kick) p.kickAim = aimFromInput(mx, my) ?? p.kickAim;
        else if (p.input.kick && Number.isFinite(m.aim) && Math.abs(m.aim) <= Math.PI) p.kickAim = m.aim;
        p.input = { mx, my, act, kick };
        p.inSeq = Number.isFinite(m.q) ? m.q | 0 : p.inSeq; p.inAt = Date.now();
      } break;
      case 'ready': if (p && room.phase === 'roundEnd') p.ready = true; break;
      case 'again': if (p) room.playAgain(p); break;
      case 'kick': if (p) room.kickPlayer(p, m.name); break;
      case 'leave': if (p) { const rr = room; ws.player = null; ws.room = null; p.ws = null; if (rr.practice || rr.solo) rooms.delete(rr.code); else if (rr.phase === 'lobby') rr.removePlayer(p); else { rr.disconnect(p, true); if (![...rr.players.values()].some((q) => !q.bot && (q.connected || q.awayUntil > Date.now()))) rooms.delete(rr.code); } } break;
      case 'addBot': if (p && p.admin && room.phase === 'lobby') {
        if (room.addBot()) room.sendLobby(); else err(ws, 'Both squads are full');
      } break;
      case 'dbg': if (process.env.SS_DEBUG && p && room.w) {   // test helper: stage a situation for screenshots
        const w = room.w, byName = (nm) => room.players.get(String(nm).toLowerCase()) || p;
        const q = byName(m.name);
        if (m.op === 'freeze') { q.frozen = C.FREEZE; q.frozenBy = null; }
        else if (m.op === 'shield') { q.shield = m.v ?? 5; }
        else if (m.op === 'pos') { q.x = m.x; q.y = m.y; }
        else if (m.op === 'carry') { q.carry = m.n; w.stones = w.stones.filter((s2) => s2.n !== m.n); }
        else if (m.op === 'time') { w.time = m.v; }
        else if (m.op === 'tower') { w.tower.stones = m.stones; w.stones = w.stones.filter((s2) => !m.stones.includes(s2.n)); }
        else if (m.op === 'frisbee') {
          const kicker = m.name ? byName(m.name) : [...room.players.values()].find((q) => !room.striker(q));
          w.frisbees.push({ x: m.x, y: m.y, vx: m.vx || 0, vy: m.vy || 0, stuckT: 0, kicker });
        }
        else if (m.op === 'weather') {
          if (m.type === 'wind' || m.type === 'rain') w.weather.first = m.type;
          if (Number.isFinite(m.ang)) w.weather.ang = m.ang;
        }
        else if (m.op === 'stones') { w.stones = m.list.map((o) => ({ n: o.n, x: o.x, y: o.y, fly: 0 })); }
      } break;
      case 'ping': ws.send(JSON.stringify({ t: 'pong', c: m.c })); break;
    }
  });
  ws.on('close', () => {
    const p = ws.player, room = ws.room;
    if (p && room && p.ws === ws) room.disconnect(p);
  });
});

// heartbeat (drop dead sockets) + lobby countdown refresh + room cleanup
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
  for (const [code, r] of rooms) {
    if (r.phase === 'lobby') r.sendLobby();
    const humans = [...r.players.values()].some((q) => q.connected && !q.bot);
    if (humans) r.lastActive = Date.now();
    else if (Date.now() - r.lastActive > (r.practice || r.solo ? 60 : 600) * 1000) rooms.delete(code);
  }
}, 1000);

process.on('uncaughtException', (e) => console.error('uncaught', e));
let last = Date.now();
setInterval(() => {
  const now = Date.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  for (let i = 0; i < SPEED; i++) {
    for (const [code, r] of rooms) {
      try { r.tick(dt); } catch (e) {            // a bug in one room must never take the server down
        r.errors = (r.errors || 0) + 1; if (r.errors < 5) console.error(`room ${code}:`, e);
        if (r.errors > 100) { r.broadcast({ t: 'error', msg: 'The arena crashed. Sorry about that.' }); rooms.delete(code); }
      }
    }
  }
}, 1000 / C.TICK);

server.listen(PORT, '0.0.0.0', () => console.log(`Seven Stone running on http://localhost:${PORT}`));
