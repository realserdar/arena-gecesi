// Karakterler ve hareket verileri. Kare (frame) birimi: 60 kare = 1 saniye.
// s = ilk aktif kare, a = aktif kare sayısı, r = toparlanma, rg = menzil, w = yana tolerans
// h: 'h' yüksek, 'm' orta, 'l' alçak, 't' tutuş. hs = vurunca sersemletme, bs = blokta sersemletme
// step = vuruş boyunca toplam ileri adım (metre)
//
// MENZİL KURALI: rg ve step yalnızca burada, ortak tabloda durur. Bütün karakterler aynı vuruşu
// aynı mesafeden vurur; karakterler güç, hız, can ve vuruş stili ile ayrılır.

export const IN = { F: 1, B: 2, U: 4, D: 8, LP: 16, RP: 32, LK: 64, RK: 128, TH: 256, RA: 512 };
export const BTNS = [['LP', 16], ['RP', 32], ['LK', 64], ['RK', 128]];

const BASE = {
  // Y1 (sol yumruk)
  jab:       { s: 10, a: 2, r: 13, dmg: 7,  h: 'h', rg: 1.3,  w: .45, hs: 17, bs: 12, push: .035, anim: 'jabL', next: { LP: 'jab2' }, win: [12, 24] },
  jab2:      { s: 10, a: 2, r: 16, dmg: 9,  h: 'h', rg: 1.35, w: .45, hs: 19, bs: 13, push: .04, anim: 'crossR', next: { RP: 'jabFin', RK: 'jabHigh' }, win: [12, 25], step: .12 },
  jabFin:    { s: 13, a: 3, r: 22, dmg: 14, h: 'm', rg: 1.35, w: .55, hs: 22, bs: 14, push: .09, anim: 'bodyR', step: .24 },
  jabHigh:   { s: 15, a: 3, r: 24, dmg: 15, h: 'h', rg: 1.55, w: .6,  hs: 0,  bs: 13, push: .1, anim: 'roundHighR', kd: 1, step: .12 },
  elbow:     { s: 13, a: 3, r: 19, dmg: 14, h: 'm', rg: 1.3,  w: .5,  hs: 23, bs: 14, push: .06, anim: 'elbowR', step: .4 },
  hook:      { s: 12, a: 3, r: 17, dmg: 10, h: 'h', rg: 1.3,  w: 1.2, hs: 20, bs: 13, push: .05, anim: 'hookL', track: .5 },
  lowjab:    { s: 11, a: 2, r: 14, dmg: 5,  h: 'l', rg: 1.25, w: .45, hs: 14, bs: 12, push: .03, anim: 'lowJab', crouch: 1 },
  // Y2 (sağ yumruk)
  straight:  { s: 12, a: 2, r: 18, dmg: 11, h: 'h', rg: 1.4,  w: .45, hs: 20, bs: 14, push: .05, anim: 'crossR', next: { LK: 'strKick', LP: 'strHook' }, win: [14, 27], step: .16 },
  strKick:   { s: 14, a: 3, r: 22, dmg: 14, h: 'm', rg: 1.55, w: .5,  hs: 22, bs: 13, push: .08, anim: 'roundMidL', step: .16 },
  strHook:   { s: 13, a: 3, r: 20, dmg: 12, h: 'h', rg: 1.35, w: .7,  hs: 23, bs: 14, push: .06, anim: 'hookL', step: .16 },
  body:      { s: 14, a: 3, r: 20, dmg: 13, h: 'm', rg: 1.4,  w: .5,  hs: 22, bs: 15, push: .06, anim: 'bodyR', next: { LP: 'bodyHook' }, win: [16, 29], step: .34 },
  bodyHook:  { s: 13, a: 3, r: 22, dmg: 13, h: 'm', rg: 1.35, w: .6,  hs: 22, bs: 13, push: .09, anim: 'bodyL', step: .16 },
  uppercut:  { s: 15, a: 3, r: 18, dmg: 15, h: 'm', rg: 1.3,  w: .5,  hs: 0,  bs: 13, push: .015, anim: 'upperR', launch: .12, step: .2 },
  power:     { s: 20, a: 3, r: 24, dmg: 21, h: 'm', rg: 1.5,  w: .6,  hs: 0,  bs: 18, push: .14, anim: 'overhand', kd: 1, step: .4 },
  // T1 (sol tekme)
  midkick:   { s: 13, a: 3, r: 18, dmg: 12, h: 'm', rg: 1.55, w: .5,  hs: 20, bs: 14, push: .06, anim: 'roundMidL', next: { RK: 'kickFin' }, win: [16, 28] },
  kickFin:   { s: 15, a: 3, r: 24, dmg: 14, h: 'h', rg: 1.55, w: .6,  hs: 0,  bs: 13, push: .1, anim: 'roundHighR', kd: 1, step: .16 },
  frontkick: { s: 15, a: 3, r: 20, dmg: 13, h: 'm', rg: 1.6,  w: .5,  hs: 18, bs: 12, push: .16, anim: 'teepR', step: .2 },
  sidekick:  { s: 17, a: 3, r: 22, dmg: 16, h: 'm', rg: 1.6,  w: .55, hs: 24, bs: 15, push: .15, anim: 'sideL', step: .3 },
  lowkick:   { s: 12, a: 3, r: 18, dmg: 8,  h: 'l', rg: 1.5,  w: .5,  hs: 16, bs: 12, push: .04, anim: 'lowKickR', next: { RK: 'lowHigh' }, win: [15, 27] },
  lowHigh:   { s: 16, a: 3, r: 24, dmg: 13, h: 'h', rg: 1.55, w: .6,  hs: 24, bs: 13, push: .08, anim: 'roundHighL', step: .16 },
  // T2 (sağ tekme)
  highkick:  { s: 14, a: 3, r: 22, dmg: 16, h: 'h', rg: 1.6,  w: .7,  hs: 26, bs: 14, push: .07, anim: 'roundHighR', chKd: 1, track: .3 },
  knee:      { s: 13, a: 3, r: 22, dmg: 15, h: 'm', rg: 1.25, w: .5,  hs: 22, bs: 15, push: .05, anim: 'kneeR', chLaunch: .11, step: .48 },
  spin:      { s: 20, a: 3, r: 24, dmg: 22, h: 'h', rg: 1.6,  w: 1.6, hs: 0,  bs: 14, push: .12, anim: 'spinBack', kd: 1, track: 1 },
  sweep:     { s: 18, a: 4, r: 30, dmg: 14, h: 'l', rg: 1.55, w: .8,  hs: 0,  bs: 10, push: .04, anim: 'sweepR', kd: 1, crouch: 1 },
  // hücum vuruşu: herkeste aynı mesafeyi kapatır, stili karaktere göre değişir
  rush:      { s: 17, a: 4, r: 25, dmg: 16, h: 'm', rg: 1.4,  w: .6,  hs: 0,  bs: 13, push: .13, anim: 'superman', kd: 1, step: 1.3 },
  jumpPunch: { s: 6,  a: 6, r: 6,  dmg: 11, h: 'm', rg: 1.4,  w: .55, hs: 18, bs: 10, push: .05, anim: 'jumpPunch', air: 1 },
  jumpKick:  { s: 7,  a: 7, r: 6,  dmg: 15, h: 'm', rg: 1.55, w: .6,  hs: 20, bs: 12, push: .08, anim: 'jumpKick', air: 1 },
  throw:     { s: 12, a: 2, r: 30, dmg: 32, h: 't', rg: 1.05, w: .5,  anim: 'grab' },
  rage:      { s: 16, a: 3, r: 40, dmg: 46, h: 'm', rg: 1.6,  w: .9,  hs: 0,  bs: 30, push: .1, anim: 'rageFist', kd: 1, armor: 1, step: .76, track: 1 },
};

const BASE_CMD = {
  LP: { n: 'jab', f: 'elbow', b: 'hook', d: 'lowjab' },
  RP: { n: 'straight', f: 'body', b: 'power', d: 'uppercut' },
  LK: { n: 'midkick', f: 'frontkick', b: 'sidekick', d: 'lowkick' },
  RK: { n: 'highkick', f: 'knee', b: 'spin', d: 'sweep' },
};

// anim: aynı vuruşun bu karakterdeki stili (menzil ve kare verisi değişmez)
export const CHARS = {
  bora: {
    alt: { shirt: 0xf97316, glove: 0x2563eb, pants: 0x1c1917, accent: 0x22d3ee, hair: 0x6b3a1e },
    id: 'bora', name: 'Bora', title: 'Dengeli kickboksçu', hp: 180, walk: 1, dmg: 1, spd: 0, scale: 1, bulk: 1,
    stats: { guc: 3, hiz: 3, kombo: 4, can: 3 },
    col: { shirt: 0x2563eb, pants: 0x161a33, skin: 0xd9a066, glove: 0xe11d48, hair: 0x15110e, belt: 0xf5f5f5, shoe: 0x1f1f1f, accent: 0xffd23f, eye: 0x3a2618, sole: 0xe8e8e8 },
    cmd: { LP: { f: 'rush' } },
    anim: { rush: 'superman', bodyHook: 'bodyL', lowkick: 'lowKickR', lowHigh: 'roundHighL', spin: 'spinBack', power: 'overhand', rage: 'rageFist' },
    special: 'Süpermen yumruğu (ileri + Y1) ve üçlü seri: Y2 → Y1 ya da Y2 → T1',
  },
  yildiz: {
    alt: { shirt: 0x14b8a6, hair: 0xf472b6, accent: 0xfacc15, belt: 0xfacc15, glove: 0x1f2937, sole: 0xfacc15 },
    id: 'yildiz', name: 'Yıldız', title: 'Hızlı Muay Thai ustası', hp: 168, walk: 1.2, dmg: .9, spd: -2, scale: .96, bulk: .9,
    stats: { guc: 2, hiz: 5, kombo: 5, can: 2 },
    col: { shirt: 0xff3d7f, pants: 0x232323, skin: 0xf0c08a, glove: 0xffffff, hair: 0x7c3aed, belt: 0x22d3ee, shoe: 0xffffff, accent: 0x22d3ee, eye: 0x4a2a6a, sole: 0x22d3ee },
    extra: { jab3: { s: 11, a: 2, r: 18, dmg: 10, h: 'm', rg: 1.35, w: .5, hs: 21, bs: 13, push: .07, anim: 'palmL', step: .2 } },
    mods: { jab2: { next: { RP: 'jabFin', RK: 'jabHigh', LP: 'jab3' } } },
    cmd: { RK: { f: 'rush' } },
    anim: {
      rush: 'flyKnee', jabFin: 'elbowR', jabHigh: 'crescentR', elbow: 'elbowUp', strKick: 'kneeL', strHook: 'elbowL', body: 'doublePalm', bodyHook: 'hookL',
      uppercut: 'upperL', power: 'backfist', sidekick: 'crescentR', kickFin: 'spinHeel', lowkick: 'lowKickL', lowHigh: 'crescentR', frontkick: 'teepL',
      highkick: 'crescentR', spin: 'spinHeel', sweep: 'sweepSpin', rage: 'rageKick',
    },
    special: 'Uçan diz (ileri + T2) ve üçlü seri: Y1 → Y1 → Y1',
  },
  demir: {
    alt: { pants: 0x1e3a8a, glove: 0xb91c1c, belt: 0xd4d4d8, accent: 0xe5e7eb, skin: 0x8d5a3b },
    id: 'demir', name: 'Demir', title: 'Ağır ve güçlü güreşçi', hp: 192, walk: .8, dmg: 1.07, spd: 2, scale: 1.06, bulk: 1.3,
    stats: { guc: 5, hiz: 1, kombo: 2, can: 5 },
    col: { shirt: 0x7c2d12, pants: 0x3f3f46, skin: 0xb07a4f, glove: 0x18181b, hair: 0x27272a, belt: 0xf59e0b, shoe: 0x111111, accent: 0xf59e0b, eye: 0x2a1a10, sole: 0x3a3a3a },
    mods: { power: { armor: 1, dmg: 23 }, throw: { dmg: 40 }, uppercut: { launch: .13 }, rush: { armor: 1 } },
    cmd: { LP: { f: 'rush' } },
    anim: {
      rush: 'shoulder', jab2: 'hookR', jabFin: 'hammer', jabHigh: 'bigBoot', strKick: 'teepL', strHook: 'hookL', body: 'headbutt', bodyHook: 'hookR',
      power: 'hammer', hook: 'hookR', midkick: 'teepL', kickFin: 'kneeR', sidekick: 'kneeL', lowkick: 'stomp', lowHigh: 'hookR', frontkick: 'bigBoot',
      highkick: 'bigBoot', spin: 'lariat', rage: 'rageHammer',
    },
    special: 'Omuz darbesi (ileri + Y1) ve çekiç yumruk (geri + Y2) vuruş yese de durmaz',
  },
  kartal: {
    alt: { shirt: 0x111827, pants: 0xfef3c7, hair: 0xf59e0b, accent: 0xf59e0b, glove: 0x7f1d1d, belt: 0x7f1d1d, shoe: 0x7f1d1d },
    id: 'kartal', name: 'Kartal', title: 'Akrobatik tekvandocu', hp: 178, walk: 1.05, dmg: 1, spd: 0, scale: 1.02, bulk: .95,
    stats: { guc: 3, hiz: 4, kombo: 4, can: 3 },
    col: { shirt: 0x16a34a, pants: 0xf4f4f5, skin: 0xe8b48a, glove: 0x0f172a, hair: 0xb91c1c, belt: 0x0f172a, shoe: 0x0f172a, accent: 0x4ade80, eye: 0x1f4d2a, sole: 0xe8e8e8 },
    mods: { highkick: { s: 13 }, midkick: { s: 12 } },
    cmd: { RK: { f: 'rush' } },
    anim: {
      rush: 'flyKick', jab2: 'gyaku', jabFin: 'backfist', jabHigh: 'spinHook', straight: 'gyaku', strKick: 'sideL', strHook: 'knifeL', elbow: 'knifeR', body: 'gyakuLow',
      bodyHook: 'jabL', power: 'gyakuDeep', hook: 'knifeL', midkick: 'sideL', kickFin: 'axeR', sidekick: 'spinBack', lowkick: 'lowSideL', lowHigh: 'axeR',
      highkick: 'spinHook', spin: 'tornado', sweep: 'sweepSpin', rage: 'rageKick',
    },
    special: 'Uçan tekme (ileri + T2) ve dönen tekme serisi: T1 → T2',
  },
};

// vuruş stillerinin adları; k = tekme (ses ve efekt için)
export const ANIMS = {
  jabL: { n: 'Sol direk' }, crossR: { n: 'Düz sağ' }, hookL: { n: 'Sol kroşe' }, hookR: { n: 'Sağ kroşe' }, bodyR: { n: 'Gövdeye sağ' }, bodyL: { n: 'Karaciğer yumruğu' },
  upperR: { n: 'Aparkat' }, upperL: { n: 'Sol aparkat' }, overhand: { n: 'Tepeden yumruk' }, elbowR: { n: 'Yatay dirsek' }, elbowL: { n: 'Sol dirsek' }, elbowUp: { n: 'Yükselen dirsek' },
  backfist: { n: 'Dönen sırt yumruğu' }, palmL: { n: 'Adımlı direk' }, doublePalm: { n: 'Çift yumruk' }, gyaku: { n: 'Karşı yumruk' }, gyakuLow: { n: 'Gövdeye karşı yumruk' }, gyakuDeep: { n: 'Derin duruş yumruğu' },
  knifeL: { n: 'Ters el yumruğu' }, knifeR: { n: 'Savurma yumruk' }, hammer: { n: 'Çekiç yumruk' }, headbutt: { n: 'Kafa darbesi' }, lowJab: { n: 'Alçak yumruk' }, superman: { n: 'Süpermen yumruğu' },
  shoulder: { n: 'Omuz darbesi' }, lariat: { n: 'Kol savurma' },
  roundMidL: { n: 'Orta tekme', k: 1 }, roundHighR: { n: 'Yüksek tekme', k: 1 }, roundHighL: { n: 'Sol yüksek tekme', k: 1 }, lowKickR: { n: 'Baldır tekmesi', k: 1 }, lowKickL: { n: 'Sol baldır tekmesi', k: 1 },
  teepR: { n: 'İtme tekmesi', k: 1 }, teepL: { n: 'Sol itme tekmesi', k: 1 }, sideL: { n: 'Yan tekme', k: 1 }, lowSideL: { n: 'Alçak yan tekme', k: 1 }, crescentR: { n: 'Hilal tekme', k: 1 }, axeR: { n: 'Balta tekme', k: 1 },
  bigBoot: { n: 'Postal tekmesi', k: 1 }, stomp: { n: 'Ayak ezme', k: 1 }, spinBack: { n: 'Dönen arka tekme', k: 1 }, spinHook: { n: 'Dönen çengel tekme', k: 1 }, spinHeel: { n: 'Dönen topuk tekmesi', k: 1 }, tornado: { n: 'Kasırga tekmesi', k: 1 },
  kneeR: { n: 'Diz', k: 1 }, kneeL: { n: 'Sol diz', k: 1 }, flyKnee: { n: 'Uçan diz', k: 1 }, flyKick: { n: 'Uçan tekme', k: 1 }, sweepR: { n: 'Süpürme', k: 1 }, sweepSpin: { n: 'Dönerek süpürme', k: 1 },
  jumpPunch: { n: 'Zıplama yumruğu' }, jumpKick: { n: 'Zıplama tekmesi', k: 1 }, grab: { n: 'Tutuş' }, rageFist: { n: 'Öfke yumruğu' }, rageKick: { n: 'Öfke tekmesi', k: 1 }, rageHammer: { n: 'Öfke çekici' },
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
    m.anim = (c.anim || {})[k] || m.anim;
    m.kick = !!ANIMS[m.anim].k;
    if (m.h !== 't' && k !== 'rage' && !m.air) m.s = Math.max(7, m.s + c.spd);
    m.fwd = m.step ? m.step / (m.s + m.a) : 0; // hız farkı ilerleme mesafesini değiştirmesin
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

// Hareketin bu karakterdeki adı ve özelliği
export function moveName(cid, id) {
  const m = MOVES[cid][id];
  const x = m.launch ? ' (havaya kaldırır)' : m.kd ? ' (yere serer)' : '';
  return ANIMS[m.anim].n + x;
}
