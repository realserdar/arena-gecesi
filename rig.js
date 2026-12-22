// Dövüşçü iskeleti: poz değerlerini (kalça, gövde, el ve ayak hedefleri) ters kinematikle kemiklere çevirir.
// Koordinatlar dövüşçünün kendi uzayında: +z rakibe doğru, +y yukarı, +x dövüşçünün solu.
import * as THREE from 'three';
import { makeSkinned } from './models.js?v=bf253339';
import { N, CH, stanceOf, animOf, statePose, contactOf } from './anims.js?v=bf253339';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _a = V(), _b = V(), _c = V(), _h = V(), _q = Q(), _q2 = Q();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const eul = (x, y, z, out) => out.setFromEuler(_e.set(x, y, z, 'YXZ'));
function hingeBasis(a, hinge, out) { // a: uzuv yönü, hinge: eklem menteşesi (bükülme açısından bağımsız)
  _x.copy(a).normalize(); _y.crossVectors(hinge, _x).normalize(); _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

// model yüklenemezse kullanılacak ölçüler (Bora)
const REST = {
  Root: [null, 0, 0, 0], pelvis: ['Root', 0, .994, .006], spine_01: ['pelvis', 0, 1.081, -.026], spine_02: ['spine_01', 0, 1.146, -.017], spine_03: ['spine_02', 0, 1.209, -.026], neck_01: ['spine_03', 0, 1.563, .014], head: ['neck_01', 0, 1.662, .047],
};
for (const [s, k] of [[1, 'l'], [-1, 'r']]) Object.assign(REST, {
  ['clavicle_' + k]: ['spine_03', s * .024, 1.487, .027], ['upperarm_' + k]: ['clavicle_' + k, s * .217, 1.458, .02], ['lowerarm_' + k]: ['upperarm_' + k, s * .391, 1.26, .019], ['hand_' + k]: ['lowerarm_' + k, s * .526, 1.131, .211],
  ['thigh_' + k]: ['pelvis', s * .112, .986, -.005], ['calf_' + k]: ['thigh_' + k, s * .152, .539, .03], ['foot_' + k]: ['calf_' + k, s * .2, .091, .016], ['ball_' + k]: ['foot_' + k, s * .202, .026, .147],
});
function fallback(c) {
  const bones = {}, obj = new THREE.Group(), mats = [];
  const mat = col => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: .6 }); mats.push(m); return m; };
  const M = { skin: mat(c.col.skin), shirt: mat(c.shirtless ? c.col.skin : c.col.shirt), pants: mat(c.col.pants), glove: mat(c.col.glove) };
  for (const n in REST) { const b = bones[n] = new THREE.Bone(); b.name = n; const [p, x, y, z] = REST[n]; if (p) { const r = REST[p]; b.position.set(x - r[1], y - r[2], z - r[3]); bones[p].add(b); } else obj.add(b); }
  const limb = (a, b, r, m) => { const v = bones[b].position, g = new THREE.Mesh(new THREE.CapsuleGeometry(r, v.length(), 4, 8), m); g.position.copy(v).multiplyScalar(.5); g.quaternion.setFromUnitVectors(V(0, 1, 0), v.clone().normalize()); g.castShadow = true; bones[a].add(g); };
  limb('pelvis', 'spine_01', .15, M.pants); limb('spine_01', 'spine_02', .14, M.shirt); limb('spine_03', 'neck_01', .15, M.shirt); limb('neck_01', 'head', .055, M.skin);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), M.skin); hd.position.set(0, .09, .03); hd.castShadow = true; bones.head.add(hd);
  for (const k of 'lr') {
    limb('upperarm_' + k, 'lowerarm_' + k, .05, M.skin); limb('lowerarm_' + k, 'hand_' + k, .04, M.skin); limb('thigh_' + k, 'calf_' + k, .08, M.pants); limb('calf_' + k, 'foot_' + k, .055, M.pants); limb('foot_' + k, 'ball_' + k, .045, M.glove);
    const h = new THREE.Mesh(new THREE.SphereGeometry(.065, 10, 8), M.glove); h.position.copy(bones['hand_' + k].position).normalize().multiplyScalar(.05); bones['hand_' + k].add(h);
  }
  return { obj, bones, mats, accentMat: null };
}

const ORDER = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', ...['l', 'r'].flatMap(k => ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'thigh_', 'calf_', 'foot_', 'ball_'].map(b => b + k))];

class Rig {
  constructor(c, skin) {
    this.cid = c.id; this.scale = c.scale;
    this.root = new THREE.Group(); this.fig = new THREE.Group(); this.root.add(this.fig); this.fig.add(skin.obj); this.root.scale.setScalar(c.scale);
    this.mats = skin.mats; this.accentMat = skin.accentMat; this.bones = skin.bones;
    const obj = skin.obj; obj.updateMatrixWorld(true);
    const inv = new THREE.Matrix4(); this.fig.updateMatrixWorld(true); inv.copy(this.fig.matrixWorld).invert();
    this.P = {}; this.Q0 = {}; this.R = {}; this.p = {}; this.up = {};
    for (const n of ORDER) {
      const b = this.bones[n], mm = new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld), s = V();
      this.P[n] = V(); this.Q0[n] = Q(); mm.decompose(this.P[n], this.Q0[n], s);
      this.R[n] = Q(); this.p[n] = V(); this.up[n] = b.parent.name;
    }
    const pb = this.bones.pelvis.parent, pm = new THREE.Matrix4().multiplyMatrices(inv, pb.matrixWorld);
    this.baseInv = pm.clone().invert(); this.baseQ = Q().setFromRotationMatrix(pm);
    const P = this.P;
    this.k = P.thigh_l.y / .986; // boy oranı: pozlar 1,82 m'lik bedene göre yazıldı
    this.ankle = P.foot_l.y; this.footLen = P.ball_l.z - P.foot_l.z;
    this.B0 = {}; this.len = {};
    for (const k of 'lr') {
      const ua = V().subVectors(P['lowerarm_' + k], P['upperarm_' + k]), fa = V().subVectors(P['hand_' + k], P['lowerarm_' + k]);
      const th = V().subVectors(P['calf_' + k], P['thigh_' + k]), sh = V().subVectors(P['foot_' + k], P['calf_' + k]);
      this.len['a' + k] = [ua.length(), fa.length()]; this.len['l' + k] = [th.length(), sh.length()];
      const ha = V().crossVectors(ua, fa).normalize(), hl = V().crossVectors(th, V(0, 0, -1)).normalize();
      this.B0['upperarm_' + k] = hingeBasis(ua, ha, Q()).invert(); this.B0['lowerarm_' + k] = hingeBasis(fa, ha, Q()).invert();
      this.B0['thigh_' + k] = hingeBasis(th, hl, Q()).invert(); this.B0['calf_' + k] = hingeBasis(sh, hl, Q()).invert();
    }
    this.cur = new Float32Array(N); this.off = new Float32Array(N); this.tgt = new Float32Array(N); this.out = new Float32Array(N);
    this.offT = 1; this.offD = .1; this.key = ''; this.lastSf = 0; this.started = false;
    this.sp = {}; // darbe yayları
    this.tips = { L: V(), R: V(), fl: V(), fr: V() };
    this.zc = {}; // her vuruşun doğal temas uzaklığı
  }

  // uzuv: iki kemikli ters kinematik
  limb(A, B, C, T, pole, lens) {
    const p = this.p, S = p[A], [l1, l2] = lens;
    const d = _a.subVectors(T, S); let L = d.length(); const mx = (l1 + l2) * .9985, mn = Math.abs(l1 - l2) + .06;
    if (L > mx || L < mn) { const n = clamp(L, mn, mx); d.multiplyScalar(n / (L || 1)); L = n; }
    const dir = d.divideScalar(L);
    const perp = _b.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (perp.lengthSq() < 1e-6) perp.set(0, 0, 1).addScaledVector(dir, -dir.z);
    perp.normalize();
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    p[B].copy(S).addScaledVector(dir, a).addScaledVector(perp, h);
    p[C].copy(S).addScaledVector(dir, L);
    const u = _c.subVectors(p[B], S), hinge = _h.crossVectors(u, perp.negate()).normalize();
    this.R[A].copy(hingeBasis(u, hinge, _q)).multiply(this.B0[A]);
    this.R[B].copy(hingeBasis(u.subVectors(p[C], p[B]), hinge, _q)).multiply(this.B0[B]);
  }

  // poz vektörünü kemiklere uygula. dz: vuruşun rakibe uzanması için ek ilerleme
  solve(v, ext) {
    const { P, R, p, k } = this, C = CH;
    const ry = v[C.ry], cs = Math.cos(-ry), sn = Math.sin(-ry);
    const dz = ext ? ext.dz / k : 0, dx_ = dz * sn, dz_ = dz * cs; // dünya ilerlemesi -> dönen bedenin uzayı
    const fL = V(v[C.flx], Math.max(0, v[C.fly]), v[C.flz]), fR = V(v[C.frx], Math.max(0, v[C.fry]), v[C.frz]);
    if (ext) { fL.x += dx_ * ext.wl; fL.z += dz_ * ext.wl; fR.x += dx_ * ext.wr; fR.z += dz_ * ext.wr; fL.y += ext.yl; fR.y += ext.yr; }
    let px = v[C.px] + dx_, py = v[C.py], pz = v[C.pz] + dz_;
    // --- ayak bileği hedefleri
    const foot = (f, pitch) => { const g = 1 - smooth(.04, .22, f.y); f.multiplyScalar(k); f.y += this.ankle + Math.sin(Math.max(0, pitch)) * this.footLen * g; return g; };
    const gL = foot(fL, v[C.flp]), gR = foot(fR, v[C.frp]);
    // --- kalça: yerdeki ayaklar bacak boyunu aşmasın diye gerekirse alçalır
    eul(v[C.pp], v[C.pyaw], v[C.pr], R.pelvis);
    let hy = P.pelvis.y + py * k; const cx = px * k, cz = pz * k;
    for (const [f, g, s] of [[fL, gL, 'l'], [fR, gR, 'r']]) if (g > .5) {
      const o = _a.subVectors(P['thigh_' + s], P.pelvis).applyQuaternion(R.pelvis), dx = f.x - cx - o.x, dz2 = f.z - cz - o.z, L = (this.len['l' + s][0] + this.len['l' + s][1]) * .992;
      const mxy = f.y + Math.sqrt(Math.max(.04, L * L - dx * dx - dz2 * dz2)) - o.y; if (hy > mxy) hy = mxy;
    }
    p.pelvis.set(cx, hy, cz + P.pelvis.z);
    const low = (hy - P.pelvis.y) / k; // gerçek kalça yüksekliği (eller buna göre kayar)
    // --- gövde ve baş
    const chest = Q().copy(R.pelvis).multiply(eul(v[C.sx], v[C.sy], v[C.sz], _q));
    const child = (n, par) => p[n].subVectors(P[n], P[par]).applyQuaternion(R[par]).add(p[par]);
    R.spine_01.copy(R.pelvis).slerp(chest, .3); child('spine_01', 'pelvis');
    R.spine_02.copy(R.pelvis).slerp(chest, .68); child('spine_02', 'spine_01');
    R.spine_03.copy(chest); child('spine_03', 'spine_02'); child('neck_01', 'spine_03');
    eul(v[C.hx], v[C.hy], v[C.hz], R.head);
    { // baş gövdeye göre en fazla ~80 derece döner
      const rel = _q.copy(chest).invert().multiply(R.head); if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
      const ang = 2 * Math.acos(Math.min(1, rel.w)); if (ang > 1.35) { _q2.identity().slerp(rel, 1.35 / ang); R.head.copy(chest).multiply(_q2); }
    }
    R.neck_01.copy(chest).slerp(R.head, .5); child('head', 'neck_01');
    // --- kollar
    for (const [s, h, sg] of [['l', C.Lx, 1], ['r', C.Rx, -1]]) {
      const T = V(v[h] + px, v[h + 1] + low, v[h + 2] + pz).multiplyScalar(k);
      const cl = 'clavicle_' + s, ua = 'upperarm_' + s, la = 'lowerarm_' + s, ha = 'hand_' + s;
      R[cl].copy(chest); child(cl, 'spine_03'); child(ua, cl);
      // omuz, hedefe doğru öne ve yukarı açılır
      const to = _a.subVectors(T, p[ua]), L = to.length(), full = this.len['a' + s][0] + this.len['a' + s][1], w = smooth(.55, 1.05, L / full) * .3;
      const sd = _b.subVectors(p[ua], p[cl]).normalize(), goal = _c.copy(to).normalize(); _q.setFromUnitVectors(sd, goal); _q2.identity().slerp(_q, w);
      R[cl].premultiply(_q2); child(ua, cl);
      this.limb(ua, la, ha, T, V(v[h + 3], v[h + 4], v[h + 5]), this.len['a' + s]);
      const roll = v[h + 6], ax = _a.subVectors(p[ha], p[la]).normalize();
      R[ha].copy(R[la]).premultiply(_q.setFromAxisAngle(ax, roll)); R[la].premultiply(_q2.identity().slerp(_q, .45));
    }
    // --- bacaklar
    for (const [s, f, F, g] of [['l', C.flx, fL, gL], ['r', C.frx, fR, gR]]) {
      const th = 'thigh_' + s, ca = 'calf_' + s, fo = 'foot_' + s, ba = 'ball_' + s; child(th, 'pelvis');
      this.limb(th, ca, fo, F, V(v[f + 6], v[f + 7], v[f + 8]), this.len['l' + s]);
      const yaw = v[f + 3], pit = v[f + 4], flex = v[f + 5];
      const ground = eul(pit, yaw, 0, Q()), air = Q().copy(R[ca]).multiply(eul(flex, 0, 0, _q));
      R[fo].copy(air).slerp(ground, g); child(ba, fo);
      R[ba].copy(R[fo]); if (g > .01 && pit > 0) R[ba].slerp(eul(0, yaw, 0, _q), g * .9);
    }
    // --- kemiklere yaz
    const wq = this.wq || (this.wq = {});
    for (const n of ORDER) {
      const w = wq[n] || (wq[n] = Q()); w.copy(R[n]).multiply(this.Q0[n]);
      const par = wq[this.up[n]] || this.baseQ; this.bones[n].quaternion.copy(_q.copy(par).invert().multiply(w));
    }
    this.bones.pelvis.position.copy(p.pelvis).applyMatrix4(this.baseInv);
    // --- bütün bedenin dönüşü (dönen tekme, havada savrulma, yerde yatma)
    const f = this.fig, py_ = p.pelvis.y, t = v[C.tilt], tr = v[C.troll];
    f.quaternion.setFromEuler(_e.set(t, ry, tr, 'YXZ'));
    _a.set(0, py_, 0); f.position.copy(_a).sub(_b.copy(_a).applyQuaternion(_q.setFromEuler(_e.set(t, 0, tr, 'YXZ')))); f.position.y += v[C.gy] * k;
    if (t || tr) f.position.applyAxisAngle(_c.set(0, 1, 0), ry);
  }

  // vuruş uzvunun rakibe bakan ucu (yerel z)
  contactZ(an) {
    const p = this.p, c = an.c[0], n = { L: 'hand_l', R: 'hand_r', Le: 'lowerarm_l', Re: 'lowerarm_r', fl: 'foot_l', fr: 'foot_r', kl: 'calf_l', kr: 'calf_r', H: 'head', S: 'upperarm_l' }[c];
    return _a.copy(p[n]).applyEuler(_e.set(0, this.ryNow, 0, 'YXZ')).z / this.k + an.c[1];
  }
  naturalReach(name) { // vuruşu temas anında bir kez çöz, ne kadar uzandığını ölç
    if (this.zc[name] === undefined) {
      const an = animOf(this.cid, name); an.eval(1, this.tmp || (this.tmp = new Float32Array(N))); this.ryNow = this.tmp[CH.ry];
      this.solve(this.tmp, null); this.zc[name] = this.contactZ(an);
    }
    return this.zc[name];
  }

  // darbe itkisi: h yükseklik, side darbenin geldiği yan (-1..1)
  kick(h, hv, side = 0) {
    const s = (ch, a, f = 6, z = .3) => { const o = this.sp[ch] || (this.sp[ch] = { x: 0, v: 0, f, z }); o.v += a; };
    if (h === 'h') { s('hx', -7 * hv); s('hy', side * 9 * hv); s('hz', side * 4 * hv); s('sx', -3.4 * hv); s('sy', side * 4 * hv); s('pz', -.5 * hv, 5, .6); }
    else if (h === 'l') { s('pr', side * 3 * hv + .8); s('sx', 3 * hv); s('py', -1.1 * hv, 5, .5); }
    else if (h === 'b') { s('sx', -2.4 * hv); s('Lz', -1.3 * hv, 7, .5); s('Rz', -1.3 * hv, 7, .5); s('pz', -.6 * hv, 5, .6); }
    else if (h === 'a') { s('sx', 1.6 * hv, 8, .5); s('sy', side * 2, 8, .5); }
    else { s('sx', 6.5 * hv); s('hx', 5 * hv); s('sy', side * 3 * hv); s('pz', -.8 * hv, 5, .6); s('Lz', -.5 * hv); s('Rz', -.5 * hv); }
  }

  // her ekran karesinde: f = sim durumu, o = rakip
  update(f, o, S, time, dt) {
    const t = this.tgt, ext = statePose(f, o, S, time, t, this);
    const key = f.st + '/' + f.mv;
    if (!this.started) { this.cur.set(t); this.started = true; this.key = key; }
    if (key !== this.key || f.sf < this.lastSf) { // yumuşak geçiş: eski pozdan farkı sakla, hızla erit
      for (let i = 0; i < N; i++) this.off[i] = this.cur[i] - t[i];
      const w = this.off[CH.ry]; this.off[CH.ry] = w - Math.round(w / (Math.PI * 2)) * Math.PI * 2;
      this.offT = 0; this.offD = f.st === 'move' ? .085 : f.st === 'hit' || f.st === 'air' ? .07 : f.st === 'block' ? .06 : .17;
      this.key = key;
    }
    this.lastSf = f.sf; this.offT += dt;
    const u = clamp(this.offT / this.offD, 0, 1), k = (1 - u) * (1 - u) * (1 + 2 * u), c = this.cur, out = this.out;
    for (let i = 0; i < N; i++) out[i] = c[i] = t[i] + this.off[i] * k;
    // darbe yayları yalnızca görüntüye eklenir
    const h = Math.min(dt, .05) / 2;
    for (const ch in this.sp) { const s = this.sp[ch], w = 6.283 * s.f; for (let n = 0; n < 2; n++) { s.v += (-w * w * s.x - 2 * s.z * w * s.v) * h; s.x += s.v * h; } out[CH[ch]] += clamp(s.x, -1.1, 1.1); }
    if (S.hitstop > 0 && (f.st === 'hit' || f.st === 'air' || f.st === 'block')) out[CH.px] += Math.sin(time * 95) * .012;
    this.solve(out, ext);
    this.root.position.set(f.x, f.y, f.z); this.root.rotation.y = Math.atan2(f.fx, f.fz);
  }
  // vuran uzvun dünya konumu (iz efekti için)
  tip(limb, out) {
    const n = { L: 'hand_l', R: 'hand_r', Le: 'lowerarm_l', Re: 'lowerarm_r', fl: 'ball_l', fr: 'ball_r', kl: 'calf_l', kr: 'calf_r', H: 'head', S: 'upperarm_l' }[limb];
    this.root.updateMatrixWorld(true); return this.bones[n].getWorldPosition(out);
  }
}

export function buildFighter(c) { return new Rig(c, makeSkinned(c.id, c.col) || fallback(c)); }
export { contactOf };
