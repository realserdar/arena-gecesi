// Karakter modeli (ilkel şekillerden eklemli iskelet) ve poz tabanlı animasyon.
import * as THREE from 'three';
import { MOVES, CHARS } from './data.js';
import { makeSkinned } from './models.js';

const JOINTS = ['hip', 'spine', 'chest', 'head', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shL', 'thR', 'shR'];

const IDLE = {
  hy: -.07, hip: [0, -.35, 0], spine: [.12, 0, 0], chest: [0, 0, 0], head: [-.05, .35, 0],
  uaL: [-1.1, 0, .15], faL: [-1.7, 0, 0], uaR: [-.6, 0, -.35], faR: [-2.2, 0, 0],
  thL: [-.32, 0, .08], shL: [.38, 0, 0], thR: [.3, 0, -.08], shR: [.42, 0, 0],
};
const CROUCH = { hy: -.36, spine: [.35, 0, 0], thL: [-1.15, 0, .1], shL: [1.75, 0, 0], thR: [-.55, 0, -.1], shR: [1.6, 0, 0], uaL: [-1.0, 0, .2], faL: [-1.8, 0, 0] };

const RAW = {
  crouch: CROUCH,
  jabL_w: { uaL: [-1.2, 0, .1], faL: [-1.9, 0, 0] },
  jabL: { chest: [0, -.35, 0], uaL: [-1.55, 0, -.12], faL: [-.08, 0, 0], head: [-.05, .6, 0] },
  crossR_w: { chest: [0, -.15, 0] },
  crossR: { chest: [0, .75, 0], spine: [.2, 0, 0], uaR: [-1.55, 0, .1], faR: [-.06, 0, 0], head: [0, -.3, 0] },
  bodyR_w: { chest: [0, -.2, 0], hy: -.12 },
  bodyR: { hy: -.2, spine: [.4, 0, 0], chest: [0, .7, 0], uaR: [-1.15, 0, .15], faR: [-.35, 0, 0] },
  upperR_w: { hy: -.28, spine: [.45, 0, 0], chest: [0, -.3, 0], uaR: [-.2, 0, -.25], faR: [-1.7, 0, 0], thL: [-.8, 0, .1], shL: [1.1, 0, 0], thR: [-.2, 0, -.1], shR: [1.0, 0, 0] },
  upperR: { hy: .04, spine: [-.25, 0, 0], chest: [0, .5, 0], uaR: [-2.75, 0, .15], faR: [-1.0, 0, 0], head: [-.3, 0, 0] },
  hookL_w: { chest: [0, .35, 0], uaL: [-1.3, 0, 1.2], faL: [-1.7, 0, 0] },
  hookL: { chest: [0, -.75, 0], uaL: [-1.45, 0, .35], faL: [-1.35, 0, 0] },
  power_w: { hy: 0, spine: [-.3, 0, 0], chest: [0, -.5, 0], uaR: [-2.9, 0, -.4], faR: [-.9, 0, 0] },
  power: { hy: -.22, spine: [.55, 0, 0], chest: [0, .6, 0], uaR: [-1.25, 0, 0], faR: [-.25, 0, 0], thL: [-.7, 0, .1], shL: [.6, 0, 0] },
  lowJab_w: { ...CROUCH, uaL: [-1.1, 0, .1], faL: [-1.8, 0, 0] },
  lowJab: { ...CROUCH, spine: [.55, 0, 0], uaL: [-1.75, 0, 0], faL: [-.1, 0, 0] },
  kickMidL_w: { thL: [-1.4, 0, .1], shL: [2.0, 0, 0], hy: -.03 },
  kickMidL: { thL: [-1.55, 0, .05], shL: [.1, 0, 0], thR: [.05, 0, 0], shR: [.15, 0, 0], spine: [-.2, 0, 0], hip: [0, -.6, 0] },
  kickLowL_w: { hy: -.25, thL: [-.6, 0, .1], shL: [1.4, 0, 0], thR: [-.3, 0, 0], shR: [1.2, 0, 0], spine: [.3, 0, 0] },
  kickLowL: { hy: -.3, thL: [-1.0, 0, .05], shL: [.05, 0, 0], thR: [-.25, 0, 0], shR: [1.3, 0, 0], spine: [.35, 0, 0] },
  frontKick_w: { thR: [-1.5, 0, 0], shR: [2.1, 0, 0], spine: [-.05, 0, 0] },
  frontKick: { thR: [-1.65, 0, 0], shR: [0, 0, 0], thL: [0, 0, 0], shL: [.15, 0, 0], spine: [-.4, 0, 0], hip: [0, 0, 0] },
  kickHighR_w: { thR: [-.9, 0, -1.0], shR: [1.9, 0, 0], spine: [0, 0, .2], chest: [0, -.3, 0] },
  kickHighR: { thR: [-1.95, 0, -.45], shR: [.05, 0, 0], thL: [0, 0, .1], shL: [.1, 0, 0], spine: [-.45, 0, .25], hip: [0, .4, 0], chest: [0, .3, 0] },
  knee_w: { thR: [-.4, 0, 0], shR: [1.2, 0, 0], uaL: [-1.4, 0, -.2], uaR: [-1.4, 0, .2], faL: [-.8, 0, 0], faR: [-.8, 0, 0] },
  knee: { thR: [-2.0, 0, 0], shR: [2.3, 0, 0], spine: [.3, 0, 0], uaL: [-.9, 0, -.2], uaR: [-.9, 0, .2], faL: [-1.2, 0, 0], faR: [-1.2, 0, 0], hy: .02 },
  sweep_w: { hy: -.5, spine: [.6, 0, 0], thL: [-1.3, 0, .2], shL: [2.0, 0, 0], thR: [-.6, 0, -.5], shR: [1.6, 0, 0], uaL: [-.6, 0, .3], faL: [-.3, 0, 0] },
  sweep: { hy: -.55, spine: [.65, 0, 0], hip: [0, .9, 0], thL: [-1.3, 0, .2], shL: [2.0, 0, 0], thR: [-1.45, 0, -.9], shR: [.1, 0, 0], uaL: [-.5, 0, .5], faL: [-.2, 0, 0] },
  spin_w: { thL: [-.3, 0, .1], shL: [.8, 0, 0] },
  spin: { thL: [-1.7, 0, .5], shL: [.05, 0, 0], spine: [-.35, 0, -.2], thR: [0, 0, 0], shR: [.1, 0, 0] },
  grab_w: { uaL: [-1.3, 0, .3], uaR: [-1.3, 0, -.3], faL: [-.8, 0, 0], faR: [-.8, 0, 0] },
  grab: { uaL: [-1.5, 0, -.25], faL: [-.4, 0, 0], uaR: [-1.5, 0, .25], faR: [-.4, 0, 0], spine: [.2, 0, 0], chest: [0, 0, 0], hip: [0, 0, 0] },
  rage_w: { hy: -.2, spine: [-.2, 0, 0], uaL: [-.4, 0, 1.0], uaR: [-.4, 0, -1.0], faL: [-1.5, 0, 0], faR: [-1.5, 0, 0], hip: [0, 0, 0] },
  rage: { hy: -.18, spine: [.35, 0, 0], uaL: [-1.6, 0, -.1], uaR: [-1.6, 0, .1], faL: [-.1, 0, 0], faR: [-.1, 0, 0], thL: [-.8, 0, .1], shL: [.6, 0, 0], thR: [.5, 0, 0], shR: [.2, 0, 0], hip: [0, 0, 0] },
  flyKick_w: { hy: -.2, thL: [-.5, 0, 0], shL: [1.2, 0, 0], thR: [-.5, 0, 0], shR: [1.2, 0, 0] },
  flyKick: { thR: [-1.6, 0, 0], shR: [0, 0, 0], thL: [-.4, 0, 0], shL: [1.9, 0, 0], spine: [-.35, 0, 0], hip: [0, 0, 0], uaL: [-.5, 0, .8], uaR: [-.5, 0, -.8] },
  shoulder_w: { hip: [0, -1.2, 0], spine: [.2, 0, 0], uaL: [-.4, 0, .1], faL: [-1.5, 0, 0] },
  shoulder: { hip: [0, -1.4, 0], spine: [.35, 0, 0], hy: -.15, uaL: [-.3, 0, .2], faL: [-1.6, 0, 0] },
  squat: { hy: -.27, spine: [.3, 0, 0], thL: [-.95, 0, .1], shL: [1.55, 0, 0], thR: [-.6, 0, -.1], shR: [1.35, 0, 0], uaL: [-.6, 0, .35], faL: [-1.4, 0, 0], uaR: [-.5, 0, -.4], faR: [-1.6, 0, 0] },
  jumpUp: { hy: .02, spine: [-.1, 0, 0], thL: [-.5, 0, .08], shL: [.9, 0, 0], thR: [-.2, 0, -.08], shR: [1.1, 0, 0], uaL: [-2.3, 0, .5], faL: [-.9, 0, 0], uaR: [-1.9, 0, -.5], faR: [-1.2, 0, 0], head: [-.15, .2, 0] },
  jumpAir: { hy: .05, spine: [.2, 0, 0], thL: [-1.5, 0, .12], shL: [2.1, 0, 0], thR: [-1.15, 0, -.12], shR: [1.9, 0, 0], uaL: [-1.4, 0, .3], faL: [-1.6, 0, 0], uaR: [-1.0, 0, -.4], faR: [-2.0, 0, 0] },
  jumpPunch_w: { hy: .05, spine: [-.3, 0, 0], thL: [-1.2, 0, .1], shL: [1.9, 0, 0], thR: [-.9, 0, -.1], shR: [1.7, 0, 0], uaR: [-2.95, 0, -.2], faR: [-.9, 0, 0], uaL: [-2.4, 0, .3], faL: [-1.0, 0, 0] },
  jumpPunch: { hy: .02, spine: [.55, 0, 0], thL: [-1.0, 0, .1], shL: [1.6, 0, 0], thR: [-.7, 0, -.1], shR: [1.4, 0, 0], uaR: [-1.3, 0, .1], faR: [-.2, 0, 0], uaL: [-1.1, 0, .3], faL: [-.4, 0, 0], chest: [0, .4, 0] },
  jumpKick_w: { hy: .05, spine: [.1, 0, 0], thL: [-1.6, 0, .1], shL: [2.2, 0, 0], thR: [-1.4, 0, -.1], shR: [2.2, 0, 0] },
  jumpKick: { hy: .05, spine: [-.35, 0, 0], thR: [-1.25, 0, 0], shR: [.05, 0, 0], thL: [-1.6, 0, .1], shL: [2.3, 0, 0], uaL: [-.8, 0, .7], faL: [-1.0, 0, 0], uaR: [-.6, 0, -.8], faR: [-1.2, 0, 0], hip: [0, -.2, 0] },
  hitH: { head: [-.7, .3, 0], spine: [-.35, 0, 0], uaL: [-.6, 0, .4], faL: [-.8, 0, 0], uaR: [-.5, 0, -.4], faR: [-.8, 0, 0] },
  hitM: { hy: -.14, spine: [.7, 0, 0], head: [.2, 0, 0], uaL: [-.5, 0, .1], faL: [-1.9, 0, 0], uaR: [-.5, 0, -.1], faR: [-1.9, 0, 0] },
  hitL: { hy: -.12, thL: [.25, 0, .1], shL: [.9, 0, 0], spine: [.25, 0, 0] },
  block: { spine: [.25, 0, 0], head: [.25, .35, 0], uaL: [-1.35, 0, -.05], faL: [-2.35, 0, 0], uaR: [-1.3, 0, .05], faR: [-2.35, 0, 0], hip: [0, -.15, 0] },
  blockLow: { ...CROUCH, uaL: [-.7, 0, .1], faL: [-1.0, 0, 0], uaR: [-.7, 0, -.1], faR: [-1.0, 0, 0] },
  air: { spine: [-.6, 0, 0], head: [-.4, 0, 0], uaL: [-2.2, 0, .6], faL: [-.3, 0, 0], uaR: [-2.2, 0, -.6], faR: [-.3, 0, 0], thL: [-.8, 0, .2], shL: [.9, 0, 0], thR: [-.3, 0, -.2], shR: [.5, 0, 0], hip: [0, 0, 0] },
  lie: { hy: 0, spine: [0, 0, 0], head: [0, .4, 0], uaL: [-.3, 0, 1.0], faL: [-.2, 0, 0], uaR: [-.2, 0, -.9], faR: [-.4, 0, 0], thL: [-.15, 0, .15], shL: [.2, 0, 0], thR: [0, 0, -.12], shR: [.5, 0, 0], hip: [0, 0, 0], chest: [0, 0, 0] },
  win: { hy: -.02, hip: [0, 0, 0], spine: [-.1, 0, 0], head: [-.25, 0, 0], uaL: [-2.9, 0, .35], faL: [-.3, 0, 0], uaR: [-.4, 0, -.25], faR: [-2.0, 0, 0], thL: [-.1, 0, .1], shL: [.1, 0, 0], thR: [.1, 0, -.1], shR: [.1, 0, 0] },
  dash: { spine: [.4, 0, 0], hy: -.12, thL: [-.7, 0, .08], shL: [.6, 0, 0], thR: [.5, 0, -.08], shR: [.6, 0, 0] },
  bdash: { spine: [-.15, 0, 0], hy: -.08, thL: [.1, 0, .08], thR: [-.4, 0, -.08], shR: [.7, 0, 0] },
};

function full(over, base = IDLE) {
  const p = { hy: base.hy };
  for (const j of JOINTS) p[j] = (base[j] || [0, 0, 0]).slice();
  for (const k in over) p[k] = Array.isArray(over[k]) ? over[k].slice() : over[k];
  return p;
}
const POSE = { idle: full({}) };
for (const k in RAW) POSE[k] = full(RAW[k]);
const CROUCH_FULL = POSE.crouch;

function lerpPose(a, b, t, out = {}) {
  out.hy = a.hy + (b.hy - a.hy) * t;
  for (const j of JOINTS) {
    const x = a[j], y = b[j], o = out[j] || (out[j] = [0, 0, 0]);
    o[0] = x[0] + (y[0] - x[0]) * t; o[1] = x[1] + (y[1] - x[1]) * t; o[2] = x[2] + (y[2] - x[2]) * t;
  }
  return out;
}
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const clamp01 = t => t < 0 ? 0 : t > 1 ? 1 : t;

const TAU = Math.PI * 2;
// Dövüş duruşunda yürüyüş: ön ayak adım atar, arka ayak toparlar (ayaklar çaprazlanmaz).
// Adım hızı simülasyondaki gerçek ilerleme hızına bağlı, böylece ayaklar yerde kaymaz.
function walkCycle(p, f, dir) {
  const spd = (dir > 0 ? .042 : .034) * (CHARS[f.cid].walk || 1);
  const ph = (f.sf * spd / .66) % 1;
  const A = .15;
  const leg = (th, sh, u0) => {
    // u0: bu bacağın döngüdeki başlangıcı; ilk yarı salınım (havada), ikinci yarı basma
    const q = (ph - u0 + 1) % 1;
    if (q < .5) {
      const u = q / .5, lift = Math.sin(Math.PI * u);
      th[0] += -dir * A * -Math.cos(Math.PI * u) - .2 * lift;
      sh[0] += .6 * lift;
    } else {
      const v = (q - .5) / .5;
      th[0] += -dir * A * (1 - 2 * v);
      sh[0] += .06 * Math.sin(Math.PI * v);
    }
  };
  // ileri: önce ön (sol) ayak; geri: önce arka (sağ) ayak
  leg(p.thL, p.shL, dir > 0 ? 0 : .5);
  leg(p.thR, p.shR, dir > 0 ? .5 : 0);
  const s1 = Math.sin(TAU * ph), s2 = Math.sin(Math.PI * ((2 * ph) % 1));
  p.hy += .016 * s2 - .012;
  p.hip[1] += .07 * s1 * dir; p.hip[2] += .035 * s1;
  p.spine[1] -= .05 * s1 * dir; p.spine[2] -= .02 * s1;
  p.spine[0] += dir > 0 ? .07 : -.03;
  p.head[0] -= dir > 0 ? .05 : -.02; p.head[1] += .03 * s1 * dir;
  p.uaL[0] += .06 * Math.sin(TAU * ph + .7); p.uaR[0] -= .06 * Math.sin(TAU * ph + .7);
  p.faL[0] -= .05 * s2; p.faR[0] -= .05 * s2;
}

// Vuruşlara ağırlık aktarımı: kalça döner, arka topuk döner, ağırlık öne iner, destek dizi bükülür.
// k < 0 hazırlıkta hafif geri yüklenmeyi, k = 1 tam isabeti gösterir.
const RIGHT_PUNCH = new Set(['crossR', 'bodyR', 'upperR', 'power', 'rage', 'jumpPunch']);
const LEFT_PUNCH = new Set(['jabL', 'hookL', 'lowJab', 'shoulder']);
const LEFT_KICK = new Set(['kickMidL', 'kickLowL', 'spin']);
const RIGHT_KICK = new Set(['kickHighR', 'frontKick', 'knee', 'flyKick']);
function strikeLayer(p, pose, k, heavy) {
  const w = heavy ? 1.25 : 1;
  if (RIGHT_PUNCH.has(pose)) {
    p.hip[1] += .32 * k * w; p.thR[1] += .45 * k * w; p.shR[0] += .14 * Math.max(0, k);
    p.shL[0] += .12 * Math.max(0, k) * w; p.hy -= .03 * Math.max(0, k) * w; p.spine[0] += .06 * k;
    p.uaL[0] -= .1 * Math.max(0, k); p.head[1] -= .1 * k;
  } else if (LEFT_PUNCH.has(pose)) {
    p.hip[1] -= .14 * k * w; p.thL[0] -= .08 * Math.max(0, k); p.shR[0] += .08 * Math.max(0, k);
    p.hy -= .015 * Math.max(0, k); p.spine[0] += .04 * k; p.uaR[0] -= .08 * Math.max(0, k);
  } else if (LEFT_KICK.has(pose)) {
    p.hip[1] -= .3 * k * w; p.thR[1] -= .35 * k; p.shR[0] += .16 * Math.max(0, k); p.spine[2] += .12 * k;
    p.uaL[2] += .25 * Math.max(0, k); p.uaR[2] -= .15 * Math.max(0, k);
  } else if (RIGHT_KICK.has(pose)) {
    p.hip[1] += .28 * k * w; p.thL[1] += .3 * k; p.shL[0] += .16 * Math.max(0, k); p.spine[2] -= .12 * k;
    p.uaR[2] -= .25 * Math.max(0, k); p.uaL[2] += .15 * Math.max(0, k);
  }
}

// ---------- Yay (ikinci dereceden) hareket yumuşatması ----------
// Pozlar arasında doğal hız, ivme ve hafif taşma verir. f: frekans (Hz), z: sönüm, r: ilk tepki.
const CH = 1 + JOINTS.length * 3;
function flat(p, out) { out[0] = p.hy; let k = 1; for (const j of JOINTS) { const a = p[j]; out[k++] = a[0]; out[k++] = a[1]; out[k++] = a[2]; } return out; }
function unflat(a, p) { p.hy = a[0]; let k = 1; for (const j of JOINTS) { const o = p[j]; o[0] = a[k++]; o[1] = a[k++]; o[2] = a[k++]; } return p; }
const JI = Object.fromEntries(JOINTS.map((j, i) => [j, 1 + i * 3]));
export class PoseSpring {
  constructor() { this.y = null; this.v = new Float32Array(CH); this.x = new Float32Array(CH); this.xp = new Float32Array(CH); this.out = full({}); }
  // anlık itki (rad/sn): ör. darbe alınca başın geriye savrulması
  kick(joint, axis, amount) { this.v[JI[joint] + axis] += amount; }
  update(target, dt, f, z, r) {
    flat(target, this.x);
    if (!this.y) { this.y = Float32Array.from(this.x); this.xp.set(this.x); return unflat(this.y, this.out); }
    const k1 = z / (Math.PI * f), k2 = 1 / ((TAU * f) * (TAU * f)), k3 = r * z / (TAU * f);
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = Math.min(dt, .1) / n;
    const y = this.y, v = this.v, x = this.x, xp = this.xp;
    for (let i = 0; i < CH; i++) {
      const xd = dt > 0 ? (x[i] - xp[i]) / Math.max(dt, 1e-4) : 0;
      // çok büyük hedef sıçramalarında (durum değişimi) taşmayı sınırla
      const xdc = Math.max(-25, Math.min(25, xd));
      for (let s = 0; s < n; s++) {
        const k2s = Math.max(k2, h * h / 2 + h * k1 / 2, h * k1);
        y[i] += h * v[i];
        v[i] += h * (x[i] + k3 * xdc - y[i] - k1 * v[i]) / k2s;
      }
      xp[i] = x[i];
    }
    return unflat(y, this.out);
  }
}
// duruma göre yay ayarı: vuruşlar canlı ve hafif taşan, darbe tepkileri esnek, yürüyüş yumuşak
export function springParams(f) {
  switch (f.st) {
    case 'move': return MOVES[f.cid][f.mv].dmg >= 15 ? [7.5, .5, 1.3] : [9, .55, 1.5];
    case 'hit': case 'throwD': return [5.5, .32, 1];
    case 'block': case 'tech': return [9, .65, 1.2];
    case 'air': case 'down': case 'getup': return [5, .75, 1];
    case 'jump': case 'jland': return [7, .55, 1.1];
    case 'dash': case 'bdash': case 'ss': return [7, .7, 1];
    case 'walkf': case 'walkb': return [10, .85, 1];
    default: return [5.5, .7, 1];
  }
}

// Simülasyon durumundan hedef pozu ve gövde ofsetlerini hesapla
export function targetPose(f, time, out) {
  out.tilt = 0; out.spinY = 0; out.jump = 0; out.lie = 0;
  const p = out.pose || (out.pose = full({}));
  switch (f.st) {
    case 'idle': case 'win': {
      if (f.st === 'win') {
        lerpPose(POSE.idle, POSE.win, ease(f.sf / 20), p);
        out.jump = Math.abs(Math.sin(time * 5)) * .06 * clamp01(f.sf / 20);
      } else {
        lerpPose(POSE.idle, POSE.idle, 0, p);
        const b = Math.sin(time * 3.2);
        p.hy += b * .012; p.spine[0] += b * .02; p.uaL[0] += b * .03; p.uaR[0] -= b * .03;
      }
      break;
    }
    case 'walkf': case 'walkb': {
      lerpPose(POSE.idle, POSE.idle, 0, p);
      walkCycle(p, f, f.st === 'walkf' ? 1 : -1);
      break;
    }
    case 'crouch': lerpPose(POSE.idle, CROUCH_FULL, ease(f.sf / 5), p); break;
    case 'move': {
      const m = MOVES[f.cid][f.mv];
      const base = m.air ? POSE.jumpAir : m.crouch ? CROUCH_FULL : POSE.idle;
      const W = POSE[m.pose + '_w'] || base, H = POSE[m.pose] || base;
      // hazırlık -> patlama -> isabet -> takip -> gard. Ağır vuruşlar hızlanarak, hafifler kırbaç gibi gelir.
      const heavy = m.dmg >= 15;
      let k = 0;
      if (f.sf < m.s) {
        const t = f.sf / m.s, cut = heavy ? .55 : .45;
        if (t < cut) { lerpPose(base, W, ease(t / cut), p); k = -.35 * Math.sin(Math.PI * t / cut); }
        else { const u = (t - cut) / (1 - cut); const e = heavy ? u * u * (1.6 - .6 * u) : 1 - (1 - u) * (1 - u) * (1 - u); lerpPose(W, H, e, p); k = e; }
      } else if (f.sf < m.s + m.a) { lerpPose(H, H, 0, p); k = 1; }
      else {
        // kısa takip, sonra hızlı geri çekiş ve gardda yerleşme
        const u = (f.sf - m.s - m.a) / m.r, hold = m.kick ? .12 : heavy ? .1 : .05, back = m.kick ? .7 : .55;
        const q = Math.min(1, Math.max(0, (u - hold) / (back - hold)));
        const e = u < hold ? 0 : 1 - (1 - q) * (1 - q) * (1 - q);
        lerpPose(H, base, e, p); k = 1 - e;
      }
      strikeLayer(p, m.pose, k, heavy);
      if (m.pose === 'spin') out.spinY = -Math.PI * 2 * ease(f.sf / (m.s + 2));
      if (m.jump) out.jump = Math.sin(Math.PI * clamp01(f.sf / (m.s + m.a + 6))) * .55;
      break;
    }
    case 'hit': {
      const H = f.hitH === 'h' ? POSE.hitH : f.hitH === 'l' ? POSE.hitL : POSE.hitM;
      lerpPose(H, POSE.idle, clamp01(1 - f.stun / 9), p);
      break;
    }
    case 'block': lerpPose(f.blockLow ? POSE.blockLow : POSE.block, f.blockLow ? POSE.blockLow : POSE.block, 0, p); break;
    case 'air': {
      lerpPose(POSE.air, POSE.air, 0, p);
      out.tilt = -1.1 - Math.min(.5, f.sf * .02);
      break;
    }
    case 'down': lerpPose(POSE.lie, POSE.lie, 0, p); out.lie = 1; out.tilt = -Math.PI / 2; break;
    case 'getup': {
      const t = ease(f.sf / 22);
      lerpPose(POSE.lie, POSE.crouch, t, p);
      out.tilt = -Math.PI / 2 * (1 - t); out.lie = 1 - t;
      break;
    }
    case 'jump': {
      if (f.sf < 5) lerpPose(POSE.idle, POSE.squat, ease(f.sf / 4), p);
      else if (f.vy > .03) lerpPose(POSE.jumpUp, POSE.jumpAir, ease((.115 - f.vy) / .085), p);
      else lerpPose(POSE.jumpAir, POSE.jumpUp, ease(clamp01(-f.vy / .1)), p);
      if (f.sf >= 5 && f.y > 0) out.tilt = f.jvx > 0 ? .25 * Math.sin(Math.PI * clamp01(f.sf / 36)) : f.jvx < 0 ? -.3 * Math.sin(Math.PI * clamp01(f.sf / 36)) : 0;
      break;
    }
    case 'jland': lerpPose(POSE.squat, POSE.idle, ease(f.sf / 7), p); break;
    case 'ss': {
      lerpPose(POSE.idle, POSE.idle, 0, p);
      const k = Math.sin(Math.PI * clamp01(f.sf / 18));
      p.spine[2] += f.ssd * .28 * k; p.hy -= .06 * k;
      p.thL[2] += .25 * k; p.thR[2] -= .25 * k;
      break;
    }
    case 'dash': lerpPose(POSE.idle, POSE.dash, Math.sin(Math.PI * clamp01(f.sf / 14)), p); break;
    case 'bdash': lerpPose(POSE.idle, POSE.bdash, Math.sin(Math.PI * clamp01(f.sf / 18)), p); break;
    case 'throwA': {
      lerpPose(POSE.grab, POSE.power, f.sf > 24 ? ease((f.sf - 24) / 8) : 0, p);
      break;
    }
    case 'throwD': lerpPose(POSE.hitH, POSE.hitH, 0, p); break;
    case 'tech': lerpPose(POSE.block, POSE.idle, ease(f.sf / 20), p); break;
    default: lerpPose(POSE.idle, POSE.idle, 0, p);
  }
  return out;
}

export function blendPose(disp, target, k) { return lerpPose(disp, target, k, disp); }
export function newPose() { return full({}); }

// ---------- Model ----------
function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...extra });
}
function capsule(r, len, m, seg = 10) {
  const g = new THREE.CapsuleGeometry(r, len, 4, seg);
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  return mesh;
}

// Blender modeli: görünmez eklem iskeleti pozu taşır, modelin kemikleri her karede onu izler
function buildSkinned(c, skin) {
  const B = c.bulk || 1;
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = .95; root.add(body);
  const hip = new THREE.Group(); body.add(hip);
  const spine = new THREE.Group(); spine.position.y = .1; hip.add(spine);
  const chest = new THREE.Group(); chest.position.y = .22; spine.add(chest);
  const head = new THREE.Group(); head.position.y = .38; chest.add(head);
  const j = { hip, spine, chest, head };
  for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
    const ua = new THREE.Group(); ua.position.set(s * .25 * B, .18, 0); chest.add(ua);
    const fa = new THREE.Group(); fa.position.y = -.29; ua.add(fa);
    const th = new THREE.Group(); th.position.set(s * .1 * B, -.02, 0); hip.add(th);
    const sh = new THREE.Group(); sh.position.y = -.44; th.add(sh);
    Object.assign(j, { ['ua' + k]: ua, ['fa' + k]: fa, ['th' + k]: th, ['sh' + k]: sh });
  }
  root.add(skin.obj);
  root.scale.setScalar(c.scale);
  root.updateMatrixWorld(true);
  // dinlenme pozunda eklem -> kemik farkını bir kez hesapla
  const links = [];
  for (const k of JOINTS) {
    const bone = skin.bones[k];
    if (!bone) continue;
    const off = new THREE.Matrix4().copy(j[k].matrixWorld).invert().multiply(bone.matrixWorld);
    links.push({ joint: j[k], bone, off });
  }
  const m = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const sync = () => {
    root.updateMatrixWorld(true);
    for (const l of links) {
      m.multiplyMatrices(l.joint.matrixWorld, l.off);
      inv.copy(l.bone.parent.matrixWorld).invert();
      m.premultiply(inv);
      m.decompose(l.bone.position, l.bone.quaternion, l.bone.scale);
      l.bone.updateMatrixWorld(true);
    }
  };
  return { root, body, j, mats: skin.mats, accentMat: skin.accentMat, gloveMats: [], sync };
}

export function buildFighter(c) {
  const skin = makeSkinned(c.id, c.col);
  if (skin) return buildSkinned(c, skin);
  const B = c.bulk || 1;
  const col = c.col;
  const M = {
    shirt: mat(col.shirt), pants: mat(col.pants, { roughness: .75 }), skin: mat(col.skin, { roughness: .5 }),
    glove: mat(col.glove, { roughness: .35 }), hair: mat(col.hair, { roughness: .8 }), belt: mat(col.belt),
    shoe: mat(col.shoe, { roughness: .4 }), accent: mat(col.accent, { emissive: col.accent, emissiveIntensity: .25 }),
    dark: mat(0x111111, { roughness: .3 }), white: mat(0xffffff, { roughness: .3 }),
  };
  const all = Object.values(M);
  const torsoMat = c.shirtless ? M.skin : M.shirt;
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  body.position.y = .95;
  const hip = new THREE.Group(); body.add(hip);

  const pelvis = capsule(.15 * B, .14, M.pants); pelvis.rotation.z = Math.PI / 2; pelvis.scale.set(1, 1, .8); hip.add(pelvis);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(.175 * B, .175 * B, .07, 20), M.belt); belt.position.y = .08; belt.scale.z = .8; hip.add(belt);
  if (c.id === 'bora' || c.id === 'kartal') {
    for (const s of [-1, 1]) { const tail = new THREE.Mesh(new THREE.BoxGeometry(.05, .2, .02), M.belt); tail.position.set(s * .05, -.03, .15 * B); tail.rotation.z = s * .2; hip.add(tail); }
  }

  const spine = new THREE.Group(); spine.position.y = .1; hip.add(spine);
  const chest = new THREE.Group(); chest.position.y = .22; spine.add(chest);
  const torso = capsule(.18 * B, .24, torsoMat); torso.position.y = .02; torso.scale.set(1.3, 1, .82); chest.add(torso);
  const abs = capsule(.15 * B, .1, torsoMat); abs.position.y = -.17; abs.scale.set(1.2, 1, .8); chest.add(abs);
  if (c.shirtless) {
    // göğüs ve karın hatları
    for (const s of [-1, 1]) { const pec = new THREE.Mesh(new THREE.SphereGeometry(.1 * B, 12, 8), M.skin); pec.position.set(s * .1 * B, .07, .1 * B); pec.scale.set(1.1, .75, .55); chest.add(pec); }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.06, .5, .02), M.accent); strap.position.set(0, -.02, .16 * B); strap.rotation.z = .6; chest.add(strap);
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.08, .02, 6, 16), M.accent); collar.rotation.x = Math.PI / 2; collar.position.y = .22; chest.add(collar);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.32 * B, .035, .02), M.accent); stripe.position.set(0, .05, .155 * B); chest.add(stripe);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.055, .065, .1, 10), M.skin); neck.position.y = .26; chest.add(neck);

  const head = new THREE.Group(); head.position.y = .38; chest.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(.125, 20, 16), M.skin); skull.scale.set(.92, 1.05, 1); skull.castShadow = true; head.add(skull);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), M.skin); jaw.position.set(0, -.06, .03); jaw.scale.set(1, .8, 1); head.add(jaw);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.022, 10, 8), M.white); eye.position.set(s * .045, .015, .108); eye.scale.set(1.2, .8, .5); head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6), M.dark); pupil.position.set(s * .045, .015, .118); head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(.05, .012, .015), M.hair); brow.position.set(s * .045, .05, .115); brow.rotation.z = s * -.25; head.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.025, 8, 6), M.skin); ear.position.set(s * .115, 0, 0); ear.scale.set(.5, 1, .8); head.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.016, .04, 6), M.skin); nose.rotation.x = Math.PI / 2; nose.position.set(0, -.01, .125); head.add(nose);

  // saç
  if (c.hair === 'spiky') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.hair); cap.position.y = .02; cap.scale.set(.98, 1.05, 1.05); head.add(cap);
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(.04, .14, 6), M.hair);
      const a = (i / 9) * Math.PI * 2;
      sp.position.set(Math.sin(a) * .07, .12, Math.cos(a) * .07 - .02);
      sp.rotation.set(Math.cos(a) * -.6 - .3, 0, Math.sin(a) * .6);
      head.add(sp);
    }
  } else if (c.hair === 'pony') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.135, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), M.hair); cap.position.y = .015; head.add(cap);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(.2, .05, .05), M.hair); fringe.position.set(0, .08, .1); fringe.rotation.x = .4; head.add(fringe);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(.03, .012, 6, 12), M.accent); tie.position.set(0, .07, -.13); head.add(tie);
    const tail = capsule(.04, .24, M.hair, 8); tail.position.set(0, -.04, -.18); tail.rotation.x = .5; head.add(tail);
    for (const s of [-1, 1]) { const lock = capsule(.025, .1, M.hair, 6); lock.position.set(s * .11, -.03, .04); head.add(lock); }
  } else if (c.hair === 'bald') {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(.085, 12, 8), M.hair); beard.position.set(0, -.085, .045); beard.scale.set(1.1, .8, .9); head.add(beard);
    const stache = new THREE.Mesh(new THREE.BoxGeometry(.09, .018, .02), M.hair); stache.position.set(0, -.035, .118); head.add(stache);
  } else if (c.hair === 'mohawk') {
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(.035, .1 + (i < 3 ? i : 5 - i) * .02, .06), M.hair);
      fin.position.set(0, .12 - Math.abs(i - 2.5) * .012, .08 - i * .04); fin.rotation.x = -.2 + i * .1; head.add(fin);
    }
  }
  if (c.band) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(.128, .018, 6, 24), M.glove); band.rotation.x = Math.PI / 2 - .15; band.position.y = .04; head.add(band);
    for (const s of [-1, 1]) { const rib = new THREE.Mesh(new THREE.BoxGeometry(.03, .16, .012), M.glove); rib.position.set(s * .03, -.03, -.14); rib.rotation.set(.5, 0, s * .3); head.add(rib); }
  }

  const arm = (side) => {
    const ua = new THREE.Group(); ua.position.set(side * .25 * B, .18, 0); chest.add(ua);
    const delt = new THREE.Mesh(new THREE.SphereGeometry(.075 * B, 12, 8), c.shirtless ? M.skin : M.shirt); delt.castShadow = true; ua.add(delt);
    const upper = capsule(.058 * B, .18, c.shirtless || c.id === 'yildiz' ? M.skin : M.shirt); upper.position.y = -.14; ua.add(upper);
    const fa = new THREE.Group(); fa.position.y = -.29; ua.add(fa);
    const fore = capsule(.05 * B, .16, M.skin); fore.position.y = -.11; fa.add(fore);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(.056 * B, .056 * B, .05, 10), M.white); wrap.position.y = -.19; fa.add(wrap);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(.078 * B, 14, 10), M.glove); glove.position.y = -.27; glove.scale.set(1, 1.1, 1.15); glove.castShadow = true; fa.add(glove);
    return [ua, fa];
  };
  const [uaL, faL] = arm(1), [uaR, faR] = arm(-1);

  const leg = (side) => {
    const th = new THREE.Group(); th.position.set(side * .1 * B, -.02, 0); hip.add(th);
    const thigh = capsule(.085 * B, .28, M.pants); thigh.position.y = -.21; th.add(thigh);
    const sh = new THREE.Group(); sh.position.y = -.44; th.add(sh);
    const shin = capsule(.07 * B, .3, M.pants); shin.position.y = -.21; sh.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(.1 * B, .07, .22), M.shoe); foot.position.set(0, -.44, .05); foot.castShadow = true; sh.add(foot);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.075 * B, .075 * B, .04, 10), M.accent); cuff.position.y = -.37; sh.add(cuff);
    return [th, sh];
  };
  const [thL, shL] = leg(1), [thR, shR] = leg(-1);

  root.scale.setScalar(c.scale);
  const j = { hip, spine, chest, head, uaL, faL, uaR, faR, thL, shL, thR, shR };
  return { root, body, j, mats: all, accentMat: M.accent, gloveMats: [M.glove] };
}

export function applyPose(model, p, extra) {
  const j = model.j;
  for (const k of JOINTS) { const r = p[k]; j[k].rotation.set(r[0], r[1], r[2]); }
  j.hip.position.y = p.hy;
  model.body.rotation.x = extra.tilt;
  model.body.position.y = .95 - extra.lie * .78 + extra.jump;
  if (model.sync) model.sync();
}
