// Çevrimiçi bağlantı ve rollback netcode.
// İki yol aynı anda denenir:
//  1) doğrudan: PeerJS / WebRTC, telefondan telefona (en hızlısı)
//  2) aktarma: herkese açık ücretsiz MQTT sunucuları üzerinden. İki telefon birbirini doğrudan
//     göremiyorsa (ör. biri mobil veride, biri evdeki Wi-Fi'da) maç buradan oynanır.
import { step, clone, hash } from './sim.js?v=bf253339';

const VER = 'v3'; // simülasyon ya da mesaj biçimi değişirse artır: farklı sürümler birbirini görmez
const PREFIX = 'arenagecesi-' + VER + '-';
const TOPIC = 'arenagecesi/' + VER + '/';
export const RELAYS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = n => Array.from({ length: n }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');
export const makeCode = () => rnd(4);
const now = () => performance.now();

const DIRECT_WAIT = 5000;  // oda bulunduktan sonra doğrudan bağlantıya tanınan süre
const LOST = 25000;        // bu kadar süre hiç mesaj gelmezse bağlantı kopmuş sayılır
const JOIN_LIMIT = 180000; // katılan en fazla bu kadar bekler

// ---------- Aktarma: küçük bir MQTT 3.1.1 istemcisi (yalnızca QoS 0) ----------
const enc = new TextEncoder(), dec = new TextDecoder();
const mstr = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, body) {
  const len = []; let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = head; out.set(len, 1); out.set(body, 1 + len.length);
  return out;
}

class Relay {
  constructor(url, topic, onmsg, onup) {
    this.url = url; this.topic = topic; this.onmsg = onmsg; this.onup = onup;
    this.ws = null; this.up = false; this.dead = false; this.wait = 1000; this.queue = [];
    this.open();
  }
  open() {
    clearTimeout(this.retry); clearInterval(this.beat); clearTimeout(this.guard);
    this.up = false;
    const old = this.ws; this.ws = null;
    try { old?.close(); } catch { }
    if (this.dead) return;
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { this.again(); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    let buf = new Uint8Array(0);
    this.guard = setTimeout(() => { if (this.ws === ws && !this.up) this.again(); }, 9000);
    ws.onopen = () => ws.send(packet(0x10, [...mstr('MQTT'), 4, 2, 0, 40, ...mstr('ag' + rnd(14))]));
    ws.onclose = ws.onerror = () => { if (this.ws === ws) this.again(); };
    ws.onmessage = e => {
      if (this.ws !== ws) return;
      const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length);
      all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) { // bir WebSocket mesajında birden çok ya da yarım paket olabilir
        let i = 1, len = 0, mul = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 5);
        if (buf.length < i + len) return;
        const p = buf.subarray(i, i + len), type = buf[0] >> 4, qos = buf[0] >> 1 & 3;
        buf = buf.slice(i + len);
        this.packet(ws, type, qos, p);
      }
    };
  }
  packet(ws, type, qos, p) {
    if (type === 2) {
      if (p[1] !== 0) { this.again(); return; }
      ws.send(packet(0x82, [0, 1, ...mstr(this.topic), 0]));
      this.beat = setInterval(() => { try { ws.send(new Uint8Array([0xC0, 0])); } catch { } }, 18000);
    } else if (type === 9) {
      clearTimeout(this.guard);
      this.up = true; this.wait = 1000;
      for (const q of this.queue.splice(0)) this.pub(q[0], q[1]);
      this.onup?.(this);
    } else if (type === 3) {
      const tl = p[0] << 8 | p[1];
      let m; try { m = JSON.parse(dec.decode(p.subarray(2 + tl + (qos ? 2 : 0)))); } catch { return; }
      if (m && typeof m === 'object') this.onmsg(m, this);
    }
  }
  again() {
    if (this.dead) return;
    clearTimeout(this.retry); clearInterval(this.beat); clearTimeout(this.guard);
    this.up = false;
    const old = this.ws; this.ws = null;
    try { old?.close(); } catch { }
    this.retry = setTimeout(() => this.open(), this.wait);
    this.wait = Math.min(this.wait * 1.7, 8000);
  }
  // keep: bağlantı o an kopuksa sakla, dönünce gönder
  pub(topic, obj, keep = false) {
    if (this.up && this.ws && this.ws.readyState === 1) {
      try { this.ws.send(packet(0x30, [...mstr(topic), ...enc.encode(JSON.stringify(obj))])); return; } catch { }
    }
    if (keep && this.queue.length < 40) this.queue.push([topic, obj]);
  }
  kick() { this.wait = 1000; this.open(); } // telefon uykudan döndü: eski soket ölü olabilir
  close() { this.dead = true; clearTimeout(this.retry); clearTimeout(this.guard); clearInterval(this.beat); const w = this.ws; this.ws = null; this.up = false; try { w?.close(); } catch { } }
}

// ---------- Oda ----------
// cb: open(kod), connected(), status(metin), error(metin), closed()
export class Net {
  constructor() { this.onmsg = null; this.reset(); }
  reset() {
    this.role = null; this.code = ''; this.cb = null; this.peer = null; this.link = null; this.relays = [];
    this.ping = 0; this.timers = []; this.uid = ''; this.gen = (this.gen || 0) + 1;
  }
  every(ms, fn) { this.timers.push(setInterval(fn, ms)); }

  // --- odayı kuran. keep verilirse aynı kodla yeniden açılır (sayfa yenilenince davet linki ölmesin)
  host(cb, keep = '') {
    this.destroy();
    const gen = this.gen;
    this.role = 'host'; this.cb = cb;
    const code = this.code = keep || makeCode();
    let shown = false;
    const ready = () => { if (this.gen === gen && !shown) { shown = true; cb.open(code); } };
    this.relays = RELAYS.map(u => new Relay(u, TOPIC + code + '/h', (m, r) => { if (this.gen === gen) this.hostMsg(m, r); }, ready));
    const start = () => {
      if (this.gen !== gen) return;
      this.makePeer(PREFIX + code, {
        open: ready,
        error: e => {
          if (e.type !== 'unavailable-id') return;
          if (!shown && !keep) { this.host(cb); return; } // kod başkasında: yenisini al
          // kendi eski bağlantımız sunucuda duruyor: kodu değiştirme, düşmesini bekle
        },
        again: start,
        conn: c => this.incoming(c),
      });
    };
    start();
    this.every(1000, () => this.watch());
    this.timers.push(setTimeout(() => { if (!shown) cb.error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'); }, 15000));
  }

  incoming(c) {
    const u = c.metadata?.u;
    c.on('open', () => {
      if (this.busy(u)) { try { c.send({ t: 'full' }); } catch { } setTimeout(() => c.close(), 400); return; }
      this.attach({ c, uid: u });
    });
  }
  busy(uid) { return !!this.link && !(uid && this.link.uid === uid) && now() - this.link.seen < 6000; }

  hostMsg(m, r) {
    const uid = m.u;
    if (typeof uid !== 'string' || !/^[A-Z0-9]{8}$/.test(uid)) return;
    const to = TOPIC + this.code + '/' + uid, d = m.d;
    if (!d || typeof d !== 'object') return;
    if (d.t === '_hi') { r.pub(to, { t: this.busy(uid) ? '_full' : '_wel', s: d.s }); return; }
    if (d.t === '_rl') { // doğrudan olmadı, aktarmadan oynanacak
      if (this.busy(uid)) { r.pub(to, { t: '_full' }); return; }
      r.pub(to, { t: '_ok' });
      if (this.link?.uid !== uid || !this.link.r) this.attach({ r, to, uid });
      return;
    }
    if (this.link?.uid !== uid) { if (d.t !== '_bye') r.pub(to, { t: '_bye' }); return; } // tanımadığımız eski bağlantı
    if (!this.link.r) return;
    this.link.r = r; // katılan hangi sunucuyu seçtiyse oradan devam
    this.receive(d);
  }

  // --- katılan: kurucu WhatsApp'tan oyuna dönene kadar kendiliğinden yeniden dener
  join(code, cb) {
    this.destroy();
    const gen = this.gen, t0 = now();
    this.role = 'guest'; this.cb = cb; this.code = code = code.toUpperCase();
    const uid = this.uid = rnd(8), to = TOPIC + code + '/h';
    const speed = new Map(); // aktarma sunucusu -> ölçülen en iyi gidiş geliş süresi
    const best = () => [...speed].filter(([r]) => r.up).sort((a, b) => a[1] - b[1])[0]?.[0];
    const hello = r => r.pub(to, { u: uid, d: { t: '_hi', s: now() } });
    let trying = null, tryAt = 0, wel = false, welAt = 0, full = 0, last = '', relayOnly = false;
    const status = s => { if (s !== last) { last = s; cb.status?.(s); } };
    const tryDirect = () => {
      if (this.gen !== gen || this.link || relayOnly || trying || !this.peer?.open) return;
      const c = trying = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { u: uid } });
      tryAt = now();
      if (!c) { trying = null; return; }
      c.on('open', () => {
        if (this.gen !== gen || this.link || relayOnly) { c.close(); return; }
        this.attach({ c });
      });
      c.on('data', d => { if (d?.t === 'full') full = now(); });
      c.on('close', () => { if (trying === c) trying = null; });
      c.on('error', () => { if (trying === c) trying = null; });
    };
    const start = () => {
      if (this.gen !== gen || this.link || relayOnly) return;
      this.makePeer(undefined, {
        open: tryDirect, again: start,
        error: e => { if (e.type === 'peer-unavailable') { const c = trying; trying = null; try { c?.close(); } catch { } } },
      });
    };
    this.relays = RELAYS.map(u => new Relay(u, TOPIC + code + '/' + uid, (d, r) => {
      if (this.gen !== gen) return;
      if (d.t === '_wel') { full = 0; const v = now() - d.s; if (v >= 0) speed.set(r, Math.min(v, speed.get(r) ?? 1e9)); if (!wel) { wel = true; welAt = now(); tryDirect(); } }
      else if (d.t === '_full') full = now();
      else if (d.t === '_ok') { if (!this.link && relayOnly) this.attach({ r, to, uid }); }
      else if (this.link?.r === r) this.receive(d);
    }, r => { if (!this.link) hello(r); }));
    start();
    this.wakeJoin = () => { trying = null; welAt = wel ? now() : 0; };
    this.every(1000, () => {
      if (this.link) { this.watch(); return; }
      const t = now();
      if (t - t0 > JOIN_LIMIT) { this.destroy(); cb.error('Bağlanılamadı. Arkadaşın yeni oda kursun, yeni linkle tekrar deneyin.'); return; }
      if (full && t - full < 3000) { status('Bu oda dolu. Boşalırsa kendiliğinden bağlanacak…'); }
      else if (wel && t - welAt < 15000) status('Oda bulundu, bağlanılıyor…');
      else if (t - t0 > 6000) status(this.relays.some(r => r.up) || this.peer?.open
        ? 'Arkadaşın bekleniyor… Oyun ekranına dönünce kendiliğinden bağlanacak. Kodu elle yazdıysan kontrol et.'
        : 'Sunucuya ulaşılamıyor, yeniden deneniyor. İnternet bağlantını kontrol et.');
      if (wel && !relayOnly && t - welAt > DIRECT_WAIT) { // doğrudan yol açılmadı
        relayOnly = true; trying = null;
        const p = this.peer; this.peer = null; try { p?.destroy(); } catch { }
      }
      if (relayOnly) { const b = best(); for (const r of this.relays) if (r === b || t - welAt > DIRECT_WAIT + 6000) r.pub(to, { u: uid, d: { t: '_rl' } }); return; }
      if (trying && t - tryAt > 9000) { const c = trying; trying = null; try { c.close(); } catch { } }
      for (const r of this.relays) hello(r);
      if ((t - t0) / 1000 % 2 < 1) tryDirect();
    });
  }

  // PeerJS nesnesi; koparsa kendini toplar
  makePeer(id, h) {
    if (typeof Peer === 'undefined') return; // aktarma tek başına da yeter
    const gen = this.gen;
    let peer;
    try { peer = id ? new Peer(id, { debug: 0, config: ICE }) : new Peer({ debug: 0, config: ICE }); } catch { return; }
    this.peer = peer;
    const mine = () => this.gen === gen && this.peer === peer;
    peer.on('open', () => { if (mine()) h.open?.(); });
    peer.on('connection', c => { if (mine()) h.conn?.(c); else c.close(); });
    peer.on('error', e => {
      if (!mine()) return;
      h.error?.(e);
      setTimeout(() => { // PeerJS ilk bağlantı hatasında nesneyi kapatır: yenisini kur
        if (!mine() || !peer.destroyed || e.type === 'browser-incompatible') return;
        this.peer = null;
        setTimeout(() => { if (this.gen === gen && !this.peer) h.again?.(); }, 2500);
      }, 50);
    });
    let last = 0;
    peer.on('disconnected', () => {
      const wait = now() - last > 10000 ? 300 : 2500; last = now();
      setTimeout(() => { if (mine() && peer.disconnected && !peer.destroyed && !this.link?.c) try { peer.reconnect(); } catch { } }, wait);
    });
  }

  // --- kurulan bağlantı: { c } doğrudan, { r, to, uid } aktarma
  attach(link) {
    const old = this.link;
    this.link = null;
    if (old?.c) try { old.c.close(); } catch { }
    link.seen = now(); this.link = link; this.ping = 0;
    if (link.c) {
      const c = link.c;
      c.on('data', d => { if (this.link === link && d && typeof d === 'object') this.receive(d); });
      c.on('close', () => { if (this.link === link) this.lost(); });
      if (this.role === 'guest') { for (const r of this.relays) r.close(); this.relays = []; }
    } else if (this.role === 'guest') {
      for (const r of this.relays) if (r !== link.r) r.close();
      this.relays = [link.r];
    }
    this.cb.connected();
  }

  receive(d) {
    this.link.seen = now();
    if (d.t === 'p') { this.send({ t: 'q', s: d.s }); return; }
    if (d.t === 'q') { const v = now() - d.s; if (v >= 0) this.ping = this.ping ? this.ping * .7 + v * .3 : v; return; }
    if (d.t === '_bye') { this.lost(); return; }
    if (d.t === 'full' || d.t[0] === '_') return;
    this.onmsg?.(d);
  }

  watch() {
    const t = now(), slept = t - (this.lastTick || t) > 3000;
    this.lastTick = t;
    if (!this.link) return;
    if (slept) this.link.seen = t; // biz uyuduk: karşı tarafa yeniden süre tanı
    if (t - this.link.seen > LOST) { this.lost(); return; }
    this.send({ t: 'p', s: t });
  }

  // bağlantı gitti; kuran taraf odayı açık tutar, aynı linkle geri dönülebilir
  lost() {
    const l = this.link; this.link = null; this.ping = 0;
    if (l?.c) try { l.c.close(); } catch { }
    const cb = this.cb;
    if (this.role === 'guest') this.destroy();
    else if (this.peer?.disconnected && !this.peer.destroyed) try { this.peer.reconnect(); } catch { }
    cb?.closed();
  }

  // telefon uykudan / başka uygulamadan döndü
  wake() {
    if (!this.role) return;
    this.lastTick = 0;
    if (this.link) this.link.seen = now();
    for (const r of this.relays) r.kick();
    if (!this.link?.c && this.peer && !this.peer.destroyed) {
      try { if (!this.peer.disconnected) this.peer.disconnect(); else this.peer.reconnect(); } catch { }
    }
    if (!this.link) this.wakeJoin?.();
  }

  send(o) {
    const l = this.link; if (!l) return;
    if (l.c) { if (l.c.open) try { l.c.send(o); } catch { } return; }
    l.r.pub(l.to, this.role === 'guest' ? { u: l.uid, d: o } : o, o.t !== 'i' && o.t !== 'p' && o.t !== 'q');
  }
  get connected() { return !!this.link; }
  get viaRelay() { return !!this.link?.r; }

  destroy() {
    if (this.link) this.send({ t: '_bye' });
    for (const t of this.timers || []) { clearInterval(t); clearTimeout(t); }
    const { peer, link, relays } = this;
    this.reset(); this.wakeJoin = null; this.lastTick = 0;
    setTimeout(() => { // _bye yola çıksın
      try { link?.c?.close(); } catch { }
      try { peer?.destroy(); } catch { }
      for (const r of relays || []) r.close();
    }, link ? 150 : 0);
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
    this.delay = ping > 220 ? 4 : ping > 120 ? 3 : 2; this.maxPred = ping > 220 ? 20 : 12;
    this.inp = [[], []];
    for (let f = 0; f < this.delay; f++) { this.inp[0][f] = 0; this.inp[1][f] = 0; }
    this.frame = 0; this.lastRemote = this.delay - 1; this.remoteAck = -1;
    this.remoteFrame = 0; this.remoteAdv = 0; this.cool = 0; this.lead = 0;
    this.every = ping > 220 ? 6 : 2; // aktarmada kaç karede bir gönderilir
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
    // öndeki taraf arada bir kare bekler; anlık dalgalanmaya değil ortalamaya bakılır, yoksa iki taraf da boşuna yavaşlar
    this.lead += ((this.frame - this.remoteFrame - this.remoteAdv) / 2 - this.lead) * .04;
    if (this.cool > 0) this.cool--;
    else if (this.lead >= .9) { this.cool = 8; this.lead -= .5; this.sendInputs(); return false; }
    this.inp[this.local][this.frame + this.delay] = bits;
    if (!this.net.viaRelay || this.frame % this.every === 0) this.sendInputs(); // her mesaj onaylanmamış tüm girdileri taşır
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
