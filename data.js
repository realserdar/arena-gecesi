// Karakterler ve hareket verileri. Kare (frame) birimi: 60 kare = 1 saniye.
// s = ilk aktif kare, a = aktif kare sayısı, r = toparlanma, rg = menzil, w = yana tolerans
// h: 'h' yüksek, 'm' orta, 'l' alçak, 't' tutuş. hs = vurunca sersemletme, bs = blokta sersemletme

export const IN = { F: 1, B: 2, U: 4, D: 8, LP: 16, RP: 32, LK: 64, RK: 128, TH: 256, RA: 512 };
export const BTNS = [['LP', 16], ['RP', 32], ['LK', 64], ['RK', 128]];

const BASE = {
  jab:       { s: 10, a: 2, r: 13, dmg: 7,  h: 'h', rg: 1.25, w: .45, hs: 17, bs: 12, push: .035, pose: 'jabL', next: { LP: 'jab2' }, win: [12, 24] },
  jab2:      { s: 10, a: 2, r: 16, dmg: 9,  h: 'h', rg: 1.3,  w: .45, hs: 19, bs: 13, push: .04, pose: 'crossR', next: { RP: 'jabFin' }, win: [12, 25], fwd: .01 },
  jabFin:    { s: 13, a: 3, r: 22, dmg: 14, h: 'm', rg: 1.3,  w: .55, hs: 22, bs: 14, push: .09, pose: 'bodyR', fwd: .015 },
  straight:  { s: 12, a: 2, r: 18, dmg: 11, h: 'h', rg: 1.4,  w: .45, hs: 20, bs: 14, push: .05, pose: 'crossR', next: { LK: 'strKick' }, win: [14, 27], fwd: .012 },
  strKick:   { s: 14, a: 3, r: 22, dmg: 14, h: 'm', rg: 1.5,  w: .5,  hs: 22, bs: 13, push: .08, pose: 'kickMidL', fwd: .01 },
  body:      { s: 14, a: 3, r: 20, dmg: 13, h: 'm', rg: 1.35, w: .5,  hs: 22, bs: 15, push: .07, pose: 'bodyR', fwd: .02 },
  uppercut:  { s: 15, a: 3, r: 18, dmg: 15, h: 'm', rg: 1.2,  w: .5,  hs: 0,  bs: 13, push: .015, pose: 'upperR', launch: .12, fwd: .012 },
  hook:      { s: 12, a: 3, r: 17, dmg: 10, h: 'h', rg: 1.25, w: 1.2, hs: 20, bs: 13, push: .05, pose: 'hookL', track: .5 },
  power:     { s: 20, a: 3, r: 24, dmg: 21, h: 'm', rg: 1.5,  w: .6,  hs: 0,  bs: 18, push: .14, pose: 'power', kd: 1, fwd: .02 },
  lowjab:    { s: 11, a: 2, r: 14, dmg: 5,  h: 'l', rg: 1.15, w: .45, hs: 14, bs: 12, push: .03, pose: 'lowJab', crouch: 1 },
  midkick:   { s: 13, a: 3, r: 18, dmg: 12, h: 'm', rg: 1.55, w: .5,  hs: 20, bs: 14, push: .06, pose: 'kickMidL' },
  lowkick:   { s: 12, a: 3, r: 18, dmg: 8,  h: 'l', rg: 1.5,  w: .5,  hs: 16, bs: 12, push: .04, pose: 'kickLowL', crouch: 1 },
  frontkick: { s: 15, a: 3, r: 20, dmg: 13, h: 'm', rg: 1.65, w: .5,  hs: 18, bs: 12, push: .16, pose: 'frontKick', fwd: .015 },
  highkick:  { s: 14, a: 3, r: 22, dmg: 16, h: 'h', rg: 1.65, w: .7,  hs: 26, bs: 14, push: .07, pose: 'kickHighR', chKd: 1, track: .3 },
  knee:      { s: 13, a: 3, r: 22, dmg: 15, h: 'm', rg: 1.1,  w: .5,  hs: 22, bs: 15, push: .05, pose: 'knee', chLaunch: .11, fwd: .03 },
  sweep:     { s: 18, a: 4, r: 30, dmg: 14, h: 'l', rg: 1.6,  w: .8,  hs: 0,  bs: 10, push: .04, pose: 'sweep', kd: 1, crouch: 1 },
  spin:      { s: 20, a: 3, r: 24, dmg: 22, h: 'h', rg: 1.7,  w: 1.6, hs: 0,  bs: 14, push: .12, pose: 'spin', kd: 1, track: 1 },
  jumpPunch: { s: 6,  a: 6, r: 6,  dmg: 11, h: 'm', rg: 1.3,  w: .55, hs: 18, bs: 10, push: .05, pose: 'jumpPunch', air: 1 },
  jumpKick:  { s: 7,  a: 7, r: 6,  dmg: 15, h: 'm', rg: 1.55, w: .6,  hs: 20, bs: 12, push: .08, pose: 'jumpKick', air: 1 },
  throw:     { s: 12, a: 2, r: 30, dmg: 32, h: 't', rg: 1.0,  w: .5,  pose: 'grab' },
  rage:      { s: 16, a: 3, r: 40, dmg: 46, h: 'm', rg: 1.6,  w: .9,  hs: 0,  bs: 30, push: .1, pose: 'rage', kd: 1, armor: 1, fwd: .04, track: 1 },
};

const BASE_CMD = {
  LP: { n: 'jab', f: 'jab', b: 'hook', d: 'lowjab' },
  RP: { n: 'straight', f: 'body', b: 'power', d: 'uppercut' },
  LK: { n: 'midkick', f: 'frontkick', b: 'midkick', d: 'lowkick' },
  RK: { n: 'highkick', f: 'knee', b: 'spin', d: 'sweep' },
};

export const CHARS = {
  bora: {
    alt: { shirt: 0xf97316, glove: 0x2563eb, pants: 0x1c1917, accent: 0x22d3ee, hair: 0x3b2314 },
    id: 'bora', name: 'Bora', title: 'Dengeli dövüşçü', hp: 180, walk: 1, dmg: 1, spd: 0, rg: 1, scale: 1, bulk: 1,
    stats: { guc: 3, hiz: 3, menzil: 3, can: 3 },
    col: { shirt: 0x2563eb, pants: 0x161a33, skin: 0xd9a066, glove: 0xe11d48, hair: 0x15110e, belt: 0xf5f5f5, shoe: 0x1f1f1f, accent: 0xffd23f, eye: 0x3a2618, sole: 0xe8e8e8 },
    hair: 'spiky', band: true,
    special: 'Düz yumruğu orta tekmeyle bağlar: Y2 → T1',
  },
  yildiz: {
    alt: { shirt: 0x14b8a6, hair: 0xf472b6, accent: 0xfacc15, belt: 0xfacc15, glove: 0x1f2937, sole: 0xfacc15 },
    id: 'yildiz', name: 'Yıldız', title: 'Hızlı ve seri', hp: 168, walk: 1.2, dmg: .88, spd: -2, rg: .95, scale: .94, bulk: .9,
    stats: { guc: 2, hiz: 5, menzil: 2, can: 2 },
    col: { shirt: 0xff3d7f, pants: 0x232323, skin: 0xf0c08a, glove: 0xffffff, hair: 0x7c3aed, belt: 0x22d3ee, shoe: 0xffffff, accent: 0x22d3ee, eye: 0x4a2a6a, sole: 0x22d3ee },
    hair: 'pony',
    extra: { jab3: { s: 9, a: 2, r: 18, dmg: 10, h: 'm', rg: 1.3, w: .5, hs: 21, bs: 13, push: .07, pose: 'jabL', fwd: .02 } },
    mods: { jab2: { next: { RP: 'jabFin', LP: 'jab3' } } },
    special: 'Üçlü seri: Y1 → Y1 → Y1',
  },
  demir: {
    alt: { pants: 0x1e3a8a, glove: 0xb91c1c, belt: 0xd4d4d8, accent: 0xe5e7eb, skin: 0x8d5a3b },
    id: 'demir', name: 'Demir', title: 'Ağır ve güçlü', hp: 205, walk: .8, dmg: 1.22, spd: 2, rg: 1.05, scale: 1.1, bulk: 1.3,
    stats: { guc: 5, hiz: 1, menzil: 3, can: 5 },
    col: { shirt: 0x7c2d12, pants: 0x3f3f46, skin: 0xb07a4f, glove: 0x18181b, hair: 0x27272a, belt: 0xf59e0b, shoe: 0x111111, accent: 0xf59e0b, eye: 0x2a1a10, sole: 0x3a3a3a },
    hair: 'bald', shirtless: true,
    extra: { shoulder: { s: 16, a: 4, r: 24, dmg: 16, h: 'm', rg: 1.3, w: .6, hs: 0, bs: 12, push: .2, pose: 'shoulder', kd: 1, fwd: .07, armor: 1 } },
    mods: { power: { armor: 1, dmg: 23 }, throw: { dmg: 42 }, uppercut: { launch: .13 } },
    cmd: { LP: { f: 'shoulder' } },
    special: 'Omuz darbesi (ileri + Y1) ve ağır yumruk (geri + Y2) vuruş yese de durmaz',
  },
  kartal: {
    alt: { shirt: 0x111827, pants: 0xfef3c7, hair: 0xf59e0b, accent: 0xf59e0b, glove: 0x7f1d1d, belt: 0x7f1d1d, shoe: 0x7f1d1d },
    id: 'kartal', name: 'Kartal', title: 'Uzun menzilli tekmeci', hp: 176, walk: 1.05, dmg: .95, spd: 0, rg: 1, kickRg: 1.18, scale: 1.04, bulk: .95,
    stats: { guc: 3, hiz: 3, menzil: 5, can: 3 },
    col: { shirt: 0x16a34a, pants: 0xf4f4f5, skin: 0xe8b48a, glove: 0x0f172a, hair: 0xb91c1c, belt: 0x0f172a, shoe: 0x0f172a, accent: 0x4ade80, eye: 0x1f4d2a, sole: 0xe8e8e8 },
    hair: 'mohawk',
    extra: { flyKick: { s: 18, a: 4, r: 26, dmg: 18, h: 'm', rg: 2.2, w: .6, hs: 0, bs: 14, push: .1, pose: 'flyKick', kd: 1, fwd: .085, jump: 1 } },
    mods: { highkick: { s: 13 } },
    cmd: { RK: { f: 'flyKick' } },
    special: 'Uçan tekme: ileri + T2, uzaktan yakalar',
  },
};

export const CHAR_IDS = Object.keys(CHARS);
export const MOVES = {};
export const CMDS = {};

for (const id of CHAR_IDS) {
  const c = CHARS[id];
  const all = { ...BASE, ...(c.extra || {}) };
  const ms = {};
  for (const k in all) {
    const m = { ...all[k], ...((c.mods || {})[k] || {}) };
    m.id = k;
    m.kick = /kick|knee|sweep|spin/i.test(m.pose);
    if (m.h !== 't' && k !== 'rage' && !m.air) m.s = Math.max(7, m.s + c.spd);
    m.rg = m.rg * c.rg * (m.kick ? (c.kickRg || 1) : 1);
    m.total = m.s + m.a - 1 + m.r;
    ms[k] = m;
  }
  MOVES[id] = ms;
  const cmd = {};
  for (const b in BASE_CMD) cmd[b] = { ...BASE_CMD[b], ...((c.cmd || {})[b] || {}) };
  CMDS[id] = cmd;
}

// Hareket adı -> tuş girdisi (CPU ve hareket listesi için)
export function inputFor(cid, moveId) {
  if (moveId === 'throw') return IN.TH;
  if (moveId === 'rage') return IN.RA;
  const dirBits = { n: 0, f: IN.F, b: IN.B, d: IN.D };
  const cmd = CMDS[cid];
  for (const [name, bit] of BTNS) for (const d of ['n', 'f', 'b', 'd']) if (cmd[name][d] === moveId) return bit | dirBits[d];
  return 0;
}

export const MOVE_NAMES = {
  jab: 'Sol direk', jab2: 'Sağ kroşe', jabFin: 'Gövde bitirici', jab3: 'Üçüncü vuruş', straight: 'Düz sağ', strKick: 'Takip tekmesi',
  body: 'Gövde yumruğu', uppercut: 'Aparkat (havaya kaldırır)', hook: 'Kanca (yana adımı yakalar)', power: 'Ağır yumruk (yere serer)',
  lowjab: 'Alçak yumruk', midkick: 'Orta tekme', lowkick: 'Alçak tekme', frontkick: 'Ön tekme (iter)', highkick: 'Yüksek tekme',
  knee: 'Diz', sweep: 'Süpürme (yere serer)', spin: 'Dönen tekme (yere serer)', throw: 'Tutuş', rage: 'Öfke saldırısı',
  shoulder: 'Omuz darbesi', flyKick: 'Uçan tekme', jumpPunch: 'Zıplama yumruğu', jumpKick: 'Zıplama tekmesi',
};
