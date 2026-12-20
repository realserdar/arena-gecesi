// Çevrimiçi bağlantı (PeerJS / WebRTC, telefondan telefona) ve rollback netcode.
import { step, clone, hash } from './sim.js';

const PREFIX = 'arenagecesi-v1-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');

export class Net {
  constructor() { this.peer = null; this.conn = null; this.ping = 0; this.onmsg = null; this.pingTimer = null; }

  host(cb) {
    this.destroy();
    const code = makeCode();
    this.code = code;
    const peer = this.peer = new Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => cb.open(code));
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { this.host(cb); return; }
      cb.error(msgFor(e));
    });
    peer.on('connection', c => {
      if (this.conn && this.conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      this.bind(c, cb);
    });
    peer.on('disconnected', () => { if (!this.conn) try { peer.reconnect(); } catch { } });
  }

  join(code, cb) {
    this.destroy();
    const peer = this.peer = new Peer({ debug: 0 });
    let opened = false;
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
      this.bind(c, cb);
      setTimeout(() => { if (!c.open && !opened) cb.error('Bağlanılamadı. Kod doğru mu, arkadaşın odada mı?'); }, 12000);
    });
    peer.on('error', e => cb.error(msgFor(e)));
    this._opened = () => { opened = true; };
  }

  bind(c, cb) {
    this.conn = c;
    c.on('open', () => {
      this._opened?.();
      cb.connected();
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.send({ t: 'p', s: performance.now() }), 1000);
    });
    c.on('data', d => {
      if (d.t === 'p') { this.send({ t: 'q', s: d.s }); return; }
      if (d.t === 'q') { const v = performance.now() - d.s; this.ping = this.ping ? this.ping * .7 + v * .3 : v; return; }
      if (d.t === 'full') { cb.error('Bu oda dolu.'); return; }
      this.onmsg?.(d);
    });
    c.on('close', () => { clearInterval(this.pingTimer); if (this.conn === c) { this.conn = null; cb.closed(); } });
    c.on('error', () => { });
  }

  send(o) { if (this.conn && this.conn.open) try { this.conn.send(o); } catch { } }
  get connected() { return !!(this.conn && this.conn.open); }

  destroy() {
    clearInterval(this.pingTimer);
    const c = this.conn; this.conn = null;
    try { c?.close(); } catch { }
    try { this.peer?.destroy(); } catch { }
    this.peer = null; this.ping = 0;
  }
}

function msgFor(e) {
  switch (e.type) {
    case 'peer-unavailable': return 'Oda bulunamadı. Kodu kontrol et.';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed': return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.';
    case 'browser-incompatible': return 'Bu tarayıcı çevrimiçi oyunu desteklemiyor. Chrome veya Safari dene.';
    default: return 'Bağlantı hatası: ' + (e.type || e.message || e);
  }
}

// ---------- Oturumlar ----------
export class LocalSession {
  constructor(S, ai) { this.S = S; this.ai = ai; this.events = []; this.frame = 0; }
  tick(bits) {
    const b2 = this.ai ? this.ai.think(this.S, 1) : 0;
    step(this.S, bits, b2);
    this.frame++;
    for (const e of this.S.ev) this.events.push({ ...e, f: this.frame });
    return true;
  }
}

// GGPO tarzı rollback: rakibin girdisi gelmeden tahminle ilerle, yanlışsa geri sar ve yeniden oyna.
export class NetSession {
  constructor(S, local, net, ping = 0) {
    this.S = S; this.local = local; this.remote = 1 - local; this.net = net;
    // girdi gecikmesi bağlantı süresine göre: iki taraf da aynı değeri kullanmalı (kurucu gönderir)
    this.delay = ping > 220 ? 4 : ping > 120 ? 3 : 2; this.maxPred = 12;
    this.inp = [[], []];
    for (let f = 0; f < this.delay; f++) { this.inp[0][f] = 0; this.inp[1][f] = 0; }
    this.frame = 0; this.lastRemote = this.delay - 1; this.remoteAck = -1;
    this.remoteFrame = 0; this.remoteAdv = 0; this.cool = 0;
    this.used = []; this.snaps = new Map(); this.events = [];
    this.myHash = new Map(); this.theirHash = new Map(); this.nextHash = 120; this.desync = false;
    this.stalled = 0; this.rollbacks = 0;
  }

  getR(f) {
    const v = this.inp[this.remote][f];
    return v === undefined ? (this.inp[this.remote][this.lastRemote] || 0) : v;
  }

  sim(f) {
    this.snaps.set(f, clone(this.S));
    const r = this.getR(f), l = this.inp[this.local][f] || 0;
    this.used[f] = r;
    if (this.local === 0) step(this.S, l, r); else step(this.S, r, l);
    for (const e of this.S.ev) this.events.push({ ...e, f });
  }

  tick(bits) {
    if (this.frame - this.lastRemote > this.maxPred) {
      if (++this.stalled % 8 === 0) this.sendInputs();
      return false;
    }
    this.stalled = 0;
    const adv = this.frame - this.remoteFrame;
    if (this.cool > 0) this.cool--;
    else if ((adv - this.remoteAdv) / 2 >= 1) { this.cool = 6; this.sendInputs(); return false; }
    this.inp[this.local][this.frame + this.delay] = bits;
    this.sendInputs();
    this.sim(this.frame);
    this.frame++;
    if (this.frame % 30 === 0) this.prune();
    return true;
  }

  sendInputs() {
    const L = this.inp[this.local];
    const from = Math.max(this.remoteAck + 1, this.frame + this.delay - 50, 0);
    const d = [];
    for (let f = from; L[f] !== undefined; f++) d.push(L[f]);
    this.net.send({ t: 'i', m: this.mid, s: from, d, a: this.lastRemote, f: this.frame, v: this.frame - this.remoteFrame });
  }

  onInputs(m) {
    const R = this.inp[this.remote];
    let rb = -1;
    for (let k = 0; k < m.d.length; k++) {
      const f = m.s + k;
      if (R[f] !== undefined) continue;
      R[f] = m.d[k];
      if (f < this.frame && this.used[f] !== m.d[k] && (rb < 0 || f < rb)) rb = f;
    }
    while (R[this.lastRemote + 1] !== undefined) this.lastRemote++;
    if (m.a > this.remoteAck) this.remoteAck = m.a;
    if (m.f > this.remoteFrame) this.remoteFrame = m.f;
    this.remoteAdv = m.v;
    if (rb >= 0 && this.snaps.has(rb)) {
      this.rollbacks++;
      this.S = clone(this.snaps.get(rb));
      const end = this.frame;
      for (let f = rb; f < end; f++) this.sim(f);
    }
    this.checkHash();
  }

  checkHash() {
    while (this.nextHash <= this.lastRemote + 1 && this.nextHash < this.frame) {
      const g = this.nextHash; this.nextHash += 120;
      const s = this.snaps.get(g);
      if (!s) continue;
      const h = hash(s);
      this.myHash.set(g, h);
      this.net.send({ t: 'h', m: this.mid, f: g, h });
      if (this.theirHash.has(g) && this.theirHash.get(g) !== h) this.desync = true;
    }
  }

  onHash(m) {
    this.theirHash.set(m.f, m.h);
    if (this.myHash.has(m.f) && this.myHash.get(m.f) !== m.h) this.desync = true;
  }

  prune() {
    const keep = Math.min(this.lastRemote, this.frame) - 3;
    for (const k of this.snaps.keys()) if (k < keep) this.snaps.delete(k);
    for (const k of this.myHash.keys()) if (k < keep - 600) { this.myHash.delete(k); this.theirHash.delete(k); }
  }
}
