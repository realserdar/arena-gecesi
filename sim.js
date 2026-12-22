// Deterministik dövüş simülasyonu. İki telefonda aynı girdilerle birebir aynı sonucu üretmeli:
// burada Math.random, Math.sin vb. kullanılmaz; sadece + - * / ve sqrt.
import { IN, BTNS, CHARS, MOVES, CMDS } from './data.js?v=bf253339';

export const FPS = 60;
export const ROUND_T = 60 * 60;
export const INTRO_T = 120;
export const KO_T = 210;
export const ARENA_R = 6.2;
const BODY = .36;
const G = .007;
const ACT = IN.LP | IN.RP | IN.LK | IN.RK | IN.TH | IN.RA;
const NEUTRAL = { idle: 1, walkf: 1, walkb: 1, crouch: 1 };

function mkF(i, cid) {
  const c = CHARS[cid];
  return {
    i, cid, x: 0, z: 0, y: 0, vy: 0, fx: 1, fz: 0, hp: c.hp, maxhp: c.hp,
    st: 'idle', sf: 0, mv: '', hitDone: false, stun: 0, hitH: 'h', blockLow: false,
    jug: 0, pvx: 0, pvz: 0, dv: 0, ssd: 0, inv: 0,
    rage: false, rageUsed: false, wins: 0, combo: 0, cdmg: 0, comboT: 0,
    prev: 0, inp: 0, buf: 0, bufD: 'n', bufT: 0, tapF: -99, tapB: -99, dh: 0, uh: 0, jvx: 0, req: '', reqT: 0,
  };
}

function placeFighters(S) {
  const [a, b] = S.p;
  a.x = -1.7; a.z = 0; a.fx = 1; a.fz = 0;
  b.x = 1.7; b.z = 0; b.fx = -1; b.fz = 0;
  for (const f of S.p) {
    f.y = 0; f.vy = 0; f.hp = f.maxhp; f.st = 'idle'; f.sf = 0; f.mv = ''; f.stun = 0; f.jug = 0;
    f.pvx = 0; f.pvz = 0; f.dv = 0; f.inv = 0; f.rage = false; f.rageUsed = false; f.combo = 0; f.cdmg = 0; f.comboT = 0;
    f.buf = 0; f.bufT = 0; f.req = ''; f.reqT = 0; f.hitDone = false; f.jvx = 0; f.uh = 0;
  }
}

export function newMatch(c0, c1, opts = {}) {
  const S = {
    frame: 0, phase: 'intro', pt: 0, round: 1, timer: ROUND_T, hitstop: 0, slow: 0,
    rwin: -1, mwin: -1, training: !!opts.training, p: [mkF(0, c0), mkF(1, c1)], ev: [],
  };
  placeFighters(S);
  if (S.training) { S.phase = 'fight'; }
  return S;
}

export function clone(S) {
  const ev = S.ev; S.ev = [];
  const c = typeof structuredClone === 'function' ? structuredClone(S) : JSON.parse(JSON.stringify(S));
  S.ev = ev;
  return c;
}

export function hash(S) {
  let h = S.frame | 0;
  for (const f of S.p) {
    h = (Math.imul(h, 31) + Math.round(f.x * 1000)) | 0;
    h = (Math.imul(h, 31) + Math.round(f.z * 1000)) | 0;
    h = (Math.imul(h, 31) + Math.round(f.y * 1000)) | 0;
    h = (Math.imul(h, 31) + f.hp) | 0;
    h = (Math.imul(h, 31) + f.sf) | 0;
  }
  return h;
}

const ev = (S, t, o = {}) => S.ev.push({ t, ...o });
const dirOf = inp => (inp & IN.D) ? 'd' : (inp & IN.F) ? 'f' : (inp & IN.B) ? 'b' : 'n';

function readInput(S, f, inp) {
  const pr = inp & ~f.prev;
  f.prev = inp; f.inp = inp;
  if (pr & ACT) { f.buf = pr & ACT; f.bufD = dirOf(inp); f.bufT = 8; }
  else if (f.bufT > 0 && --f.bufT === 0) f.buf = 0;
  if (f.reqT > 0 && --f.reqT === 0) f.req = '';
  if (pr & IN.F) { if (S.frame - f.tapF < 13) { f.req = 'dash'; f.reqT = 6; } f.tapF = S.frame; }
  if (pr & IN.B) { if (S.frame - f.tapB < 13) { f.req = 'bdash'; f.reqT = 6; } f.tapB = S.frame; }
  // yukarı: kısa dokunuş = yana adım, basılı tutma = zıplama
  if (inp & IN.U) { f.uh++; if (f.uh === 6) { f.req = 'jump'; f.reqT = 6; } }
  else { if (f.uh > 0 && f.uh < 6) { f.req = 'ssu'; f.reqT = 6; } f.uh = 0; }
  if (inp & IN.D) f.dh++;
  else { if (f.dh > 0 && f.dh < 7) { f.req = 'ssd'; f.reqT = 6; } f.dh = 0; }
}

function aim(f, o, k) {
  const dx = o.x - f.x, dz = o.z - f.z, d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1e-4) return;
  const tx = dx / d, tz = dz / d;
  if (k >= 1) { f.fx = tx; f.fz = tz; return; }
  const nx = f.fx + (tx - f.fx) * k, nz = f.fz + (tz - f.fz) * k, n = Math.sqrt(nx * nx + nz * nz);
  if (n > 1e-4) { f.fx = nx / n; f.fz = nz / n; }
}

function toIdle(S, f, o) { f.st = 'idle'; f.sf = 0; f.mv = ''; neutral(S, f, o); }

function startMove(S, f, o, id) {
  const m = MOVES[f.cid][id];
  if (!m) return;
  aim(f, o, 1);
  f.st = 'move'; f.mv = id; f.sf = 0; f.hitDone = false;
  if (id === 'rage') { f.rage = false; f.rageUsed = true; ev(S, 'rageart', { i: f.i }); }
  ev(S, 'swing', { i: f.i, heavy: m.dmg >= 15, kick: m.kick });
}

function neutral(S, f, o) {
  aim(f, o, 1);
  if (S.phase !== 'fight') { if (f.st !== 'idle') { f.st = 'idle'; f.sf = 0; } return; }
  if (f.buf) {
    const b = f.buf, d = f.bufD;
    f.buf = 0; f.bufT = 0;
    if ((b & IN.RA) && f.rage && !f.rageUsed) return startMove(S, f, o, 'rage');
    if (b & IN.TH) return startMove(S, f, o, 'throw');
    for (const [name, bit] of BTNS) if (b & bit) {
      const cmd = CMDS[f.cid][name];
      return startMove(S, f, o, cmd[d] || cmd.n);
    }
  }
  if (f.req) {
    const r = f.req; f.req = ''; f.reqT = 0;
    if (r === 'dash') { f.st = 'dash'; f.sf = 0; f.dv = .17; return; }
    if (r === 'bdash') { f.st = 'bdash'; f.sf = 0; f.dv = .15; return; }
    if (r === 'jump') { f.st = 'jump'; f.sf = 0; f.jvx = 0; return; }
    if (r === 'ssu' || r === 'ssd') { f.st = 'ss'; f.sf = 0; f.ssd = r === 'ssu' ? 1 : -1; ev(S, 'step', { i: f.i }); return; }
  }
  const inp = f.inp, w = CHARS[f.cid].walk;
  if (inp & IN.D) { if (f.st !== 'crouch') { f.st = 'crouch'; f.sf = 0; } }
  else if (inp & IN.F) { if (f.st !== 'walkf') { f.st = 'walkf'; f.sf = 0; } f.x += f.fx * .042 * w; f.z += f.fz * .042 * w; }
  else if (inp & IN.B) { if (f.st !== 'walkb') { f.st = 'walkb'; f.sf = 0; } f.x -= f.fx * .034 * w; f.z -= f.fz * .034 * w; }
  else if (f.st !== 'idle') { f.st = 'idle'; f.sf = 0; }
}

function update(S, f, o) {
  f.sf++;
  if (f.inv > 0) f.inv--;
  switch (f.st) {
    case 'idle': case 'walkf': case 'walkb': case 'crouch':
      neutral(S, f, o); break;
    case 'move': {
      const m = MOVES[f.cid][f.mv];
      if (m.next && f.buf && f.sf >= m.win[0] && f.sf <= m.win[1]) {
        for (const k in m.next) if (f.buf & IN[k]) { f.buf = 0; f.bufT = 0; startMove(S, f, o, m.next[k]); return; }
      }
      if (m.air) {
        airMove(f);
        if (f.y <= 0 && f.vy < 0) { land(S, f); break; }
        if (f.sf >= m.total) { f.st = 'jump'; f.sf = 30; f.mv = ''; }
        break;
      }
      if (m.track && f.sf < m.s) aim(f, o, m.track * .25);
      if (m.fwd && f.sf <= m.s + m.a) { f.x += f.fx * m.fwd; f.z += f.fz * m.fwd; }
      if (f.sf >= m.total) toIdle(S, f, o);
      break;
    }
    case 'hit':
      if (--f.stun <= 0) toIdle(S, f, o);
      break;
    case 'block':
      f.blockLow = !!(f.inp & IN.D);
      if (--f.stun <= 0) toIdle(S, f, o);
      break;
    case 'air':
      f.vy -= G * (1 + .05 * f.jug);
      f.y += f.vy;
      if (f.y <= 0 && f.vy < 0) { f.y = 0; f.vy = 0; f.st = 'down'; f.sf = 0; ev(S, 'land', { i: f.i }); }
      break;
    case 'down':
      if (f.hp > 0 && f.sf >= 36 && S.phase === 'fight') { f.st = 'getup'; f.sf = 0; f.inv = 24; }
      break;
    case 'getup':
      if (f.sf >= 24) toIdle(S, f, o);
      break;
    case 'jump':
      if (f.sf < 5) break; // çömelip hazırlanma
      if (f.sf === 5) {
        const w = CHARS[f.cid].walk;
        f.jvx = (f.inp & IN.F) ? .05 * w : (f.inp & IN.B) ? -.04 * w : 0;
        f.vy = .115; f.y = .01;
        ev(S, 'jump', { i: f.i });
        break;
      }
      airMove(f);
      if (f.y <= 0 && f.vy < 0) { land(S, f); break; }
      if (f.buf & (IN.LP | IN.RP | IN.LK | IN.RK) && f.y > .15) {
        const kick = f.buf & (IN.LK | IN.RK);
        f.buf = 0; f.bufT = 0;
        const m = MOVES[f.cid][kick ? 'jumpKick' : 'jumpPunch'];
        f.st = 'move'; f.mv = m.id; f.sf = 0; f.hitDone = false;
        ev(S, 'swing', { i: f.i, heavy: m.dmg >= 15, kick: !!kick });
      }
      break;
    case 'jland':
      if (f.sf >= 7) toIdle(S, f, o);
      break;
    case 'ss': {
      const v = .15 * (1 - f.sf / 18);
      f.x += f.fz * f.ssd * v; f.z -= f.fx * f.ssd * v;
      if (f.sf >= 18) toIdle(S, f, o);
      else if (f.sf >= 8 && f.buf) neutral(S, f, o);
      break;
    }
    case 'dash':
      f.x += f.fx * f.dv; f.z += f.fz * f.dv; f.dv *= .86;
      if (f.sf >= 14) toIdle(S, f, o);
      else if (f.sf >= 5 && f.buf) neutral(S, f, o);
      break;
    case 'bdash':
      f.x -= f.fx * f.dv; f.z -= f.fz * f.dv; f.dv *= .88;
      if (f.sf >= 18) toIdle(S, f, o);
      break;
    case 'throwA':
      if (f.sf === 32 && o.st === 'throwD') {
        const m = MOVES[f.cid].throw;
        const dmg = Math.round(m.dmg * CHARS[f.cid].dmg * (f.rage ? 1.1 : 1));
        damage(S, f, o, dmg);
        o.st = 'air'; o.y = .02; o.vy = .07; o.jug = 6; o.sf = 0;
        o.pvx = f.fx * .09; o.pvz = f.fz * .09;
        S.hitstop = Math.max(S.hitstop, 9);
        ev(S, 'hit', { i: f.i, d: o.i, dmg, ch: false, h: 'm', heavy: true, x: o.x, y: 1, z: o.z });
        if (o.hp <= 0) ko(S, f, o);
      }
      if (f.sf >= 52) toIdle(S, f, o);
      break;
    case 'throwD':
      // tutan oyuncunun önünde dur
      f.x = o.x + o.fx * .72; f.z = o.z + o.fz * .72; f.fx = -o.fx; f.fz = -o.fz;
      if (f.sf <= 14 && (f.buf & IN.TH) && o.st === 'throwA') { f.buf = 0; tech(S, f, o); }
      break;
    case 'tech':
      f.x -= f.fx * f.dv; f.z -= f.fz * f.dv; f.dv *= .85;
      if (f.sf >= 20) toIdle(S, f, o);
      break;
  }
}

function airMove(f) {
  f.vy -= G; f.y += f.vy;
  f.x += f.fx * f.jvx; f.z += f.fz * f.jvx;
}
function land(S, f) {
  f.y = 0; f.vy = 0; f.st = 'jland'; f.sf = 0; f.mv = ''; f.jvx = 0;
  ev(S, 'jland', { i: f.i });
}
const jumping = d => d.y > .05 && (d.st === 'jump' || (d.st === 'move' && MOVES[d.cid][d.mv].air));

function tech(S, a, b) {
  for (const f of [a, b]) { f.st = 'tech'; f.sf = 0; f.dv = .09; f.mv = ''; }
  aim(a, b, 1); aim(b, a, 1);
  ev(S, 'tech', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
}

function crouching(d) {
  return d.st === 'crouch' || (d.st === 'move' && MOVES[d.cid][d.mv].crouch) || (d.st === 'block' && d.blockLow);
}

function guards(d, h) {
  if (d.open) return false; // antrenman kuklası: savunmasız
  const stand = d.st === 'idle' || d.st === 'walkb' || (d.st === 'block' && !d.blockLow);
  const crouch = d.st === 'crouch' || (d.st === 'block' && d.blockLow);
  return h === 'l' ? crouch : stand;
}

function activeHit(a, d) {
  if (a.st !== 'move' || a.hitDone) return null;
  const m = MOVES[a.cid][a.mv];
  if (a.sf < m.s || a.sf >= m.s + m.a) return null;
  if (d.inv > 0 || d.st === 'down' || d.st === 'getup' || d.st === 'throwA' || d.st === 'throwD' || d.st === 'tech') return null;
  const dx = d.x - a.x, dz = d.z - a.z;
  const along = dx * a.fx + dz * a.fz;
  const lat = Math.abs(-dx * a.fz + dz * a.fx);
  if (along <= 0 || along > m.rg || lat > m.w) return null;
  if (d.st === 'air' && d.y > 1.6) return null;
  if (m.h === 'l' && d.st !== 'air' && d.y > .2) return null; // zıplayan alçakların üstünden geçer
  if (m.h === 't') { if (d.st === 'air' || d.y > .05 || d.st === 'hit' || d.st === 'block' || crouching(d)) return null; }
  else if (m.h === 'h' && d.st !== 'air' && crouching(d)) return null;
  return m;
}

function damage(S, a, d, dmg) {
  d.hp = S.training ? Math.max(1, d.hp - dmg) : Math.max(0, d.hp - dmg);
  if (!d.rage && !d.rageUsed && d.hp > 0 && d.hp <= d.maxhp * .3) { d.rage = true; ev(S, 'rage', { i: d.i }); }
}

function ko(S, a, d) {
  d.st = 'air'; d.y = Math.max(d.y, .02); d.vy = .1; d.jug = 8; d.sf = 0;
  d.pvx = a.fx * .14; d.pvz = a.fz * .14;
  if (S.phase === 'fight') { S.phase = 'ko'; S.pt = 0; S.slow = 80; S.hitstop = 16; ev(S, 'ko', { i: a.i, d: d.i }); }
}

function applyHit(S, a, d, m) {
  a.hitDone = true;
  if (m.h === 't') {
    a.st = 'throwA'; a.sf = 0; d.st = 'throwD'; d.sf = 0; d.mv = ''; d.buf = 0;
    ev(S, 'grab', { i: a.i });
    return;
  }
  const dm = d.st === 'move' ? MOVES[d.cid][d.mv] : null;
  const ch = !!dm;
  const armored = dm && dm.armor && d.sf < dm.s + dm.a;
  const hx = d.x - a.fx * .25, hz = d.z - a.fz * .25;
  const hy = d.y + (m.h === 'h' ? 1.45 : m.h === 'm' ? 1.05 : .45) * CHARS[d.cid].scale;
  if (d.st !== 'air' && guards(d, m.h)) {
    d.st = 'block'; d.sf = 0; d.stun = m.bs; d.blockLow = m.h === 'l'; d.mv = '';
    d.pvx = a.fx * m.push * 1.25; d.pvz = a.fz * m.push * 1.25;
    S.hitstop = Math.max(S.hitstop, 5);
    ev(S, 'block', { i: a.i, d: d.i, x: hx, y: hy, z: hz, heavy: m.dmg >= 15 });
    return;
  }
  const c = CHARS[a.cid];
  let dmg = m.dmg * c.dmg * (a.rage ? 1.1 : 1) * (ch ? 1.15 : 1);
  const comboing = d.st === 'hit' || d.st === 'air';
  if (comboing) { a.combo++; dmg *= Math.max(.35, 1 - .12 * (a.combo - 1)); }
  else { a.combo = 1; a.cdmg = 0; }
  dmg = Math.max(1, Math.round(dmg));
  a.cdmg += dmg; a.comboT = 100; d.combo = 0; d.comboT = 0;
  damage(S, a, d, dmg);
  const heavy = dmg >= 15 || !!m.launch || !!m.kd;
  ev(S, 'hit', { i: a.i, d: d.i, dmg, ch: ch && !armored, h: m.h, heavy, x: hx, y: hy, z: hz, combo: a.combo });
  if (d.hp <= 0) { ko(S, a, d); return; }
  if (armored) { S.hitstop = Math.max(S.hitstop, 6); ev(S, 'armor', { i: d.i }); return; }
  const wasAir = d.st === 'air';
  const wasJumping = jumping(d);
  d.mv = '';
  if (wasAir) {
    d.jug++;
    d.vy = Math.max(d.vy, (m.launch ? .085 : .058) - .006 * d.jug);
    if (d.jug > 7) d.vy = Math.min(d.vy, .02);
  } else if (wasJumping) {
    d.st = 'air'; d.vy = Math.max(d.vy, .05); d.jug = 3; d.sf = 0; d.jvx = 0;
  } else if (m.launch || (ch && m.chLaunch)) {
    d.st = 'air'; d.y = .02; d.vy = m.launch || m.chLaunch; d.jug = 0; d.sf = 0;
  } else if (m.kd || (ch && m.chKd)) {
    d.st = 'air'; d.y = .02; d.vy = .06; d.jug = 5; d.sf = 0;
  } else {
    d.st = 'hit'; d.sf = 0; d.stun = m.hs + (ch ? 8 : 0); d.hitH = m.h;
  }
  const pk = wasAir ? .6 : 1;
  d.pvx = a.fx * m.push * pk; d.pvz = a.fz * m.push * pk;
  S.hitstop = Math.max(S.hitstop, ch ? 11 : heavy ? 9 : 6);
  if (m.id === 'rage') { S.slow = 50; ev(S, 'ragehit', { i: a.i }); }
}

function physics(S) {
  const [a, b] = S.p;
  for (const f of S.p) {
    if (f.pvx || f.pvz) {
      f.x += f.pvx; f.z += f.pvz; f.pvx *= .8; f.pvz *= .8;
      if (Math.abs(f.pvx) + Math.abs(f.pvz) < .0005) { f.pvx = 0; f.pvz = 0; }
    }
  }
  const grabbing = a.st === 'throwA' || a.st === 'throwD';
  const flying = f => f.st === 'air' && f.y >= .5;
  if (!grabbing && !flying(a) && !flying(b)) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz), min = BODY * 2;
    if (d < min) {
      const nx = d > 1e-4 ? dx / d : a.fx, nz = d > 1e-4 ? dz / d : a.fz, o = (min - d) / 2;
      a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
    }
  }
  for (const f of S.p) {
    const r = Math.sqrt(f.x * f.x + f.z * f.z);
    if (r > ARENA_R) { f.x *= ARENA_R / r; f.z *= ARENA_R / r; }
  }
}

function hits(S) {
  const [a, b] = S.p;
  const ha = activeHit(a, b), hb = activeHit(b, a);
  if (ha && hb && ha.h === 't' && hb.h === 't') { a.hitDone = b.hitDone = true; tech(S, a, b); return; }
  const strikeA = ha && ha.h !== 't', strikeB = hb && hb.h !== 't';
  if (ha && (ha.h !== 't' || !strikeB)) applyHit(S, a, b, ha);
  if (hb && (hb.h !== 't' || !strikeA)) applyHit(S, b, a, hb);
}

function endRound(S) {
  const [a, b] = S.p;
  const ra = a.hp / a.maxhp, rb = b.hp / b.maxhp;
  const w = ra > rb ? 0 : rb > ra ? 1 : -1;
  if (w >= 0) S.p[w].wins++;
  S.rwin = w;
  if (a.wins >= 2 || b.wins >= 2) {
    S.phase = 'end'; S.pt = 0; S.mwin = a.wins >= 2 ? 0 : 1;
    ev(S, 'matchend', { w: S.mwin });
  } else {
    S.round++; S.timer = ROUND_T; placeFighters(S); S.phase = 'intro'; S.pt = 0;
  }
}

function phaseTick(S) {
  if (S.phase === 'intro') {
    S.pt++;
    if (S.pt === 1) ev(S, 'round', { n: S.round, final: S.p[0].wins === 1 && S.p[1].wins === 1 });
    if (S.pt >= INTRO_T) { S.phase = 'fight'; S.pt = 0; ev(S, 'fight'); }
  } else if (S.phase === 'ko' || S.phase === 'timeup') {
    S.pt++;
    if (S.pt === 110) {
      const [a, b] = S.p;
      const ra = a.hp / a.maxhp, rb = b.hp / b.maxhp;
      const w = ra > rb ? 0 : rb > ra ? 1 : -1;
      if (w >= 0) { const f = S.p[w]; if (NEUTRAL[f.st] || f.st === 'block' || f.st === 'hit') { f.st = 'win'; f.sf = 0; } }
      ev(S, 'roundwin', { w });
    }
    if (S.pt >= KO_T) endRound(S);
  } else if (S.phase === 'end') S.pt++;
}

export function step(S, i0, i1) {
  S.ev = [];
  S.frame++;
  const live = S.phase === 'fight';
  readInput(S, S.p[0], live ? i0 | 0 : 0);
  readInput(S, S.p[1], live ? i1 | 0 : 0);
  phaseTick(S);
  if (S.hitstop > 0) { S.hitstop--; return; }
  if (S.slow > 0) { S.slow--; if (S.slow & 1) return; }
  const [a, b] = S.p;
  update(S, a, b);
  update(S, b, a);
  physics(S);
  hits(S);
  for (const f of S.p) if (f.comboT > 0 && --f.comboT === 0) { f.combo = 0; f.cdmg = 0; }
  if (S.phase === 'fight' && !S.training && --S.timer <= 0) { S.phase = 'timeup'; S.pt = 0; ev(S, 'timeup'); }
  if (S.training) for (const f of S.p) if (f.st === 'idle' && f.hp < f.maxhp && S.frame % 2 === 0) f.hp++;
}
