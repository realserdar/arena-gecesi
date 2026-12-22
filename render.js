// 3D sahne: arena, karakterler, kamera, efektler
import * as THREE from 'three';
import { CHARS, MOVES } from './data.js?v=bf253339';
import { buildFighter, contactOf } from './rig.js?v=bf253339';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setModelEnv, setLowQuality } from './models.js?v=bf253339';

const THEMES = {
  gece: {
    name: 'Gece Çatısı', skyTop: 0x050817, skyBot: 0x2b1050, fog: 0x1a0f33, hemiSky: 0x6a7bff, hemiGround: 0x1b0d22, hemi: .55,
    sun: 0xbfd0ff, sunI: 1.6, sunPos: [-8, 14, -6], neonA: 0xff2d75, neonB: 0x22d3ee, floor: ['#2a2238', '#1c1726'], orb: 0xf4f1ff, orbSize: 4, stars: true, windows: '#ffd27a',
  },
  gunbatimi: {
    name: 'Gün Batımı Çatısı', skyTop: 0x2a1b5c, skyBot: 0xff7a45, fog: 0x8f4a5c, hemiSky: 0xffb38a, hemiGround: 0x3b1f2b, hemi: .7,
    sun: 0xffc58a, sunI: 2.2, sunPos: [10, 6, -14], neonA: 0xffb020, neonB: 0xff3d7f, floor: ['#5a3a3a', '#3e2a2c'], orb: 0xffb25a, orbSize: 7, stars: false, windows: '#ffe2a8',
  },
};
export const THEME_IDS = Object.keys(THEMES);

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Vuran el ya da ayağın arkasında kalan kısa ışık izi
class Trail {
  constructor(scene) {
    this.n = 14; this.pts = []; this.a = 0;
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(this.n * 6); this.col = new Float32Array(this.n * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const idx = []; for (let i = 0; i < this.n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.v = new THREE.Vector3(); this.c = new THREE.Color();
  }
  update(m, f, dt, on) {
    let w = 0;
    if (on && f.st === 'move') {
      const mv = MOVES[f.cid][f.mv];
      if (f.sf > mv.s * .55 && f.sf <= mv.s + mv.a + 2) { w = mv.dmg >= 13 || mv.kick ? .085 : .05; m.tip(contactOf(mv.anim).limb, this.v); this.pts.unshift([this.v.x, this.v.y, this.v.z, w, 1]); this.c.set(f.rage || f.mv === 'rage' ? 0xff4a12 : mv.dmg >= 15 ? 0xffc24a : 0x8fd0ff); }
    }
    for (const p of this.pts) p[4] -= dt * 6.5;
    while (this.pts.length && (this.pts.length > this.n || this.pts[this.pts.length - 1][4] <= 0)) this.pts.pop();
    const L = this.pts.length; this.mesh.visible = L > 2; if (L < 3) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, L - 1)], q = this.pts[Math.min(i + 1, L - 1)], r = this.pts[Math.max(0, Math.min(i, L - 1) - 1)], k = Math.max(0, p[4]) * (i < L ? 1 : 0), h = p[3] * (.35 + .65 * k);
      let dx = q[0] - r[0], dy = q[1] - r[1], dz = q[2] - r[2]; const n = Math.hypot(dx, dy, dz) || 1; dy /= n; const up = Math.abs(dy) > .8 ? 0 : 1; // şeridin eni: harekete dik
      const ox = up ? 0 : h, oy = up ? h : 0;
      this.pos.set([p[0] - ox, p[1] - oy, p[2], p[0] + ox, p[1] + oy, p[2]], i * 6);
      const b = k * k * .55; this.col.set([this.c.r * b * .3, this.c.g * b * .3, this.c.b * b * .3, this.c.r * b, this.c.g * b, this.c.b * b], i * 6);
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.color.needsUpdate = true;
  }
}

export class Renderer {
  constructor(canvas) {
    const low = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.low = low;
    setLowQuality(low);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1.5 : 2));
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.05;
    // karakterlerdeki yansımalar için yumuşak stüdyo ortamı
    const pm = new THREE.PMREMGenerator(this.r);
    setModelEnv(pm.fromScene(new RoomEnvironment(), .04).texture);
    pm.dispose();
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(42, 1, .1, 300);
    // kameraya göre konumlanan ana ışık: yüzlere ve kaslara her açıdan hacim verir
    this.key = new THREE.DirectionalLight(0xfff0e2, 1.25);
    this.scene.add(this.key, this.key.target);
    this._v1 = new THREE.Vector3(); this._v2 = new THREE.Vector3();
    this.cam.position.set(0, 2, 7);
    this.look = new THREE.Vector3(0, 1, 0);
    this.camPos = new THREE.Vector3(0, 2, 7);
    this.shake = 0; this.time = 0; this.koOrbit = 0; this.zoom = 0;
    this.models = [null, null]; this.cids = ['', ''];
    this.trails = [0, 1].map(() => new Trail(this.scene));
    this.flash = [0, 0];
    this.arena = null; this.theme = '';
    this.initFx();
    this.setArena('gece');
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = w / h < 1.2 ? 60 : 42;
    this.cam.updateProjectionMatrix();
  }

  setArena(id) {
    if (this.theme === id) return;
    this.theme = id;
    if (this.arena) { this.scene.remove(this.arena); this.arena.traverse(o => { o.geometry?.dispose(); }); }
    const T = THEMES[id];
    const g = new THREE.Group(); this.arena = g;
    this.scene.add(g);
    this.scene.fog = new THREE.Fog(T.fog, 22, 90);
    this.scene.background = new THREE.Color(T.skyBot);

    // gökyüzü
    const sky = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new THREE.Color(T.skyTop) }, b: { value: new THREE.Color(T.skyBot) } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vp; void main(){ float t = smoothstep(-.05,.55,vp.y); gl_FragColor = vec4(mix(b,a,t),1.); }',
    }));
    g.add(sky);
    if (T.stars) {
      const R = rng(9), pts = [];
      for (let i = 0; i < 700; i++) { const th = R() * Math.PI * 2, ph = .15 + R() * 1.3, r = 130; pts.push(Math.cos(th) * Math.cos(ph) * r, Math.sin(ph) * r, Math.sin(th) * Math.cos(ph) * r); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: .5, fog: false, transparent: true, opacity: .8 })));
    }
    // ay / güneş
    const orb = new THREE.Mesh(new THREE.SphereGeometry(T.orbSize, 24, 16), new THREE.MeshBasicMaterial({ color: T.orb, fog: false }));
    orb.position.set(T.sunPos[0] * 6, T.sunPos[1] * 3 + 10, T.sunPos[2] * 6); g.add(orb);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: T.orb, transparent: true, opacity: .55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(T.orbSize * 7); halo.position.copy(orb.position); g.add(halo);

    // ışıklar
    g.add(new THREE.HemisphereLight(T.hemiSky, T.hemiGround, T.hemi));
    const sun = new THREE.DirectionalLight(T.sun, T.sunI);
    sun.position.set(...T.sunPos); sun.castShadow = true;
    sun.shadow.mapSize.set(this.low ? 1024 : 2048, this.low ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -.0005; sun.shadow.normalBias = .02;
    g.add(sun); g.add(sun.target);
    for (const [c, x] of [[T.neonA, -7], [T.neonB, 7]]) {
      const pl = new THREE.PointLight(c, 30, 18, 1.6); pl.position.set(x, 3.2, x * .4); g.add(pl);
    }
    for (const z of [10, -10]) { const front = new THREE.DirectionalLight(0xfff4ea, .4); front.position.set(z * .3, 6, z); g.add(front); }

    // zemin
    const floorTex = canvasTex(1024, 1024, (x, w, h) => {
      const cx = w / 2;
      const gr = x.createRadialGradient(cx, cx, 0, cx, cx, cx);
      gr.addColorStop(0, T.floor[0]); gr.addColorStop(1, T.floor[1]);
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      // tahta paneller
      x.globalAlpha = .12;
      for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? '#000' : '#fff'; x.fillRect(i * 32, 0, 32, h); }
      x.globalAlpha = 1;
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 10;
      x.beginPath(); x.arc(cx, cx, cx * .96, 0, Math.PI * 2); x.stroke();
      x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,.3)';
      x.beginPath(); x.arc(cx, cx, cx * .25, 0, Math.PI * 2); x.stroke();
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * cx * .3, cx + Math.sin(a) * cx * .3); x.lineTo(cx + Math.cos(a) * cx * .9, cx + Math.sin(a) * cx * .9); x.stroke(); }
      x.fillStyle = 'rgba(255,255,255,.22)'; x.font = '900 120px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('ARENA', cx, cx);
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(7.2, 72), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .55, metalness: .1 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(7.25, 7.5, .5, 72, 1, true), new THREE.MeshStandardMaterial({ color: 0x15111c, roughness: .8 }));
    base.position.y = -.25; g.add(base);
    for (const [r, c] of [[7.22, T.neonA], [7.42, T.neonB]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .045, 8, 120), new THREE.MeshBasicMaterial({ color: c }));
      ring.rotation.x = Math.PI / 2; ring.position.y = r < 7.3 ? .02 : -.2; g.add(ring);
    }
    // çatı zemini
    const roofTex = canvasTex(512, 512, (x, w, h) => {
      x.fillStyle = '#1b1822'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 3;
      for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
    });
    roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping; roofTex.repeat.set(12, 12);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: roofTex, roughness: .9 }));
    roof.rotation.x = -Math.PI / 2; roof.position.y = -.5; roof.receiveShadow = true; g.add(roof);
    // korkuluk
    const railM = new THREE.MeshStandardMaterial({ color: 0x2a2433, roughness: .7 });
    for (let i = 0; i < 4; i++) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 1.1, .4), railM);
      const a = i * Math.PI / 2; wall.position.set(Math.sin(a) * 15, 0, Math.cos(a) * 15); wall.rotation.y = a; g.add(wall);
    }
    // ışık zinciri direkleri
    const poleM = new THREE.MeshStandardMaterial({ color: 0x222028, metalness: .6, roughness: .4 });
    const bulbs = [];
    const poles = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + .3;
      const p = new THREE.Vector3(Math.cos(a) * 9.5, 0, Math.sin(a) * 9.5);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 5, 8), poleM); pole.position.set(p.x, 2, p.z); g.add(pole);
      poles.push(p);
    }
    const bulbGeo = new THREE.SphereGeometry(.07, 8, 6);
    const bulbMats = [new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), new THREE.MeshBasicMaterial({ color: T.neonA }), new THREE.MeshBasicMaterial({ color: T.neonB })];
    for (let i = 0; i < poles.length; i++) {
      const a = poles[i], b = poles[(i + 1) % poles.length];
      for (let k = 1; k < 12; k++) {
        const t = k / 12, sag = Math.sin(Math.PI * t) * .9;
        const bulb = new THREE.Mesh(bulbGeo, bulbMats[k % 3]);
        bulb.position.set(a.x + (b.x - a.x) * t, 4.4 - sag, a.z + (b.z - a.z) * t); g.add(bulb); bulbs.push(bulb);
      }
    }
    this.bulbs = bulbs;
    // şehir silueti
    const winTex = canvasTex(256, 512, (x, w, h) => {
      x.fillStyle = '#0d0b14'; x.fillRect(0, 0, w, h);
      const R = rng(3);
      for (let yy = 8; yy < h; yy += 22) for (let xx = 8; xx < w; xx += 20) {
        if (R() < .45) { x.fillStyle = R() < .8 ? T.windows : '#9ad8ff'; x.globalAlpha = .5 + R() * .5; x.fillRect(xx, yy, 11, 13); }
      }
      x.globalAlpha = 1;
    });
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({ color: 0x0d0b14, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: id === 'gece' ? 1.1 : .5, map: winTex, roughness: .9 });
    const N = 90, inst = new THREE.InstancedMesh(bGeo, bMat, N), R = rng(5), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const a = R() * Math.PI * 2, r = 30 + R() * 45, w = 4 + R() * 7, hgt = 8 + R() * 38;
      m4.compose(new THREE.Vector3(Math.cos(a) * r, hgt / 2 - 6, Math.sin(a) * r), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 3), new THREE.Vector3(w, hgt, w));
      inst.setMatrixAt(i, m4);
    }
    g.add(inst);
  }

  // ---------- efektler ----------
  initFx() {
    this.glowTex = canvasTex(64, 64, (x, w) => {
      const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, w, w);
    });
    const N = 400;
    this.pN = N; this.pi = 0;
    this.pPos = new Float32Array(N * 3); this.pVel = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3);
    this.pLife = new Float32Array(N); this.pMax = new Float32Array(N); this.pSize = new Float32Array(N); this.pGrav = new Float32Array(N);
    this.pA = new Float32Array(N); this.pS = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.pA, 1));
    geo.setAttribute('size', new THREE.BufferAttribute(this.pS, 1));
    this.pGeo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.glowTex }, scale: { value: 400 } },
      vertexShader: 'attribute float alpha; attribute float size; attribute vec3 color; varying float va; varying vec3 vc; uniform float scale; void main(){ va=alpha; vc=color; vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = size*scale/-mv.z; gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying float va; varying vec3 vc; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vc, t.a*va); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; this.scene.add(pts);
    this.rings = [];
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.6, .75, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      ring.visible = false; ring.userData.life = 0; this.scene.add(ring); this.rings.push(ring);
    }
    this.hitLight = new THREE.PointLight(0xffffff, 0, 6, 2); this.scene.add(this.hitLight);
    this.auras = [0, 1].map(() => { const l = new THREE.PointLight(0xff2200, 0, 3.5, 2); this.scene.add(l); return l; });
  }

  burst(x, y, z, n, color, speed, size, life, grav = .5) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.pN;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), v = speed * (.4 + Math.random() * .8);
      this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
      this.pVel[i * 3] = Math.sin(ph) * Math.cos(th) * v; this.pVel[i * 3 + 1] = Math.cos(ph) * v * .8 + speed * .2; this.pVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * v;
      this.pCol[i * 3] = c.r; this.pCol[i * 3 + 1] = c.g; this.pCol[i * 3 + 2] = c.b;
      this.pMax[i] = this.pLife[i] = life * (.6 + Math.random() * .6);
      this.pSize[i] = size * (.5 + Math.random() * .8); this.pGrav[i] = grav;
    }
  }

  ring(x, y, z, color, size, flat = false) {
    const r = this.rings.find(r => r.userData.life <= 0) || this.rings[0];
    r.visible = true; r.position.set(x, y, z); r.material.color.set(color);
    r.userData.life = 1; r.userData.size = size; r.userData.flat = flat;
    if (flat) r.rotation.set(-Math.PI / 2, 0, 0);
  }

  stepFx(dt) {
    for (let i = 0; i < this.pN; i++) {
      if (this.pLife[i] <= 0) { this.pA[i] = 0; continue; }
      this.pLife[i] -= dt;
      const t = Math.max(0, this.pLife[i] / this.pMax[i]);
      this.pVel[i * 3 + 1] -= 9.8 * this.pGrav[i] * dt;
      const drag = Math.pow(.05, dt);
      this.pVel[i * 3] *= drag; this.pVel[i * 3 + 1] *= drag; this.pVel[i * 3 + 2] *= drag;
      this.pPos[i * 3] += this.pVel[i * 3] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt; this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      this.pA[i] = t; this.pS[i] = this.pSize[i] * (.4 + t * .6);
    }
    this.pGeo.attributes.position.needsUpdate = true; this.pGeo.attributes.alpha.needsUpdate = true;
    this.pGeo.attributes.size.needsUpdate = true; this.pGeo.attributes.color.needsUpdate = true;
    for (const r of this.rings) {
      if (r.userData.life <= 0) { r.visible = false; continue; }
      r.userData.life -= dt * 3;
      const t = 1 - r.userData.life;
      r.scale.setScalar(.2 + t * r.userData.size);
      r.material.opacity = Math.max(0, r.userData.life);
      if (!r.userData.flat) r.quaternion.copy(this.cam.quaternion);
    }
    this.hitLight.intensity *= Math.pow(.002, dt);
  }

  // Simülasyon olayları
  onEvent(e, S, view) {
    const P = S.p;
    switch (e.t) {
      case 'hit': {
        const col = e.ch ? 0xff7a1a : e.heavy ? 0xffd23f : 0xffffff;
        this.burst(e.x, e.y, e.z, e.heavy ? 34 : 18, col, e.heavy ? 6 : 4, e.heavy ? .45 : .3, .45);
        this.burst(e.x, e.y, e.z, 6, 0xffffff, 1.5, .9, .12, 0);
        this.ring(e.x, e.y, e.z, col, e.ch ? 3 : e.heavy ? 2.4 : 1.6);
        this.hitLight.position.set(e.x, e.y, e.z); this.hitLight.color.set(col); this.hitLight.intensity = e.heavy ? 25 : 12;
        this.shake = Math.max(this.shake, e.ch ? .22 : e.heavy ? .16 : .07);
        this.flash[e.d] = 1;
        // darbe itkisi: yüksekte baş savrulur, ortada gövde katlanır, alçakta bacak kayar; yön vuran uzva göre
        const am = P[e.i].mv && MOVES[P[e.i].cid][P[e.i].mv], side = am ? contactOf(am.anim).side : 0, hv = e.heavy ? 1.45 : 1;
        this.models[e.d]?.kick(e.h, hv, side); this.models[e.i]?.kick('a', hv, -side);
        break;
      }
      case 'block':
        this.models[e.d]?.kick('b', e.heavy ? 1.5 : 1);
        this.burst(e.x, e.y, e.z, 14, 0x6fc8ff, 3.5, .28, .3);
        this.ring(e.x, e.y, e.z, 0x6fc8ff, 1.2);
        this.shake = Math.max(this.shake, .04);
        break;
      case 'land': {
        const f = P[e.i];
        this.burst(f.x, .1, f.z, 16, 0xbfa98f, 2, .5, .6, .2);
        this.ring(f.x, .03, f.z, 0xffffff, 2, true);
        this.shake = Math.max(this.shake, .08);
        break;
      }
      case 'tech': this.burst(e.x, 1.1, e.z, 20, 0xffffff, 4, .3, .35); this.ring(e.x, 1.1, e.z, 0xffffff, 2); break;
      case 'grab': this.shake = Math.max(this.shake, .05); break;
      case 'rageart': { const f = P[e.i]; this.burst(f.x, 1, f.z, 50, 0xff3300, 5, .5, .7, -.2); this.ring(f.x, .05, f.z, 0xff3300, 4, true); this.zoom = 1.2; break; }
      case 'ragehit': this.zoom = 1.6; this.shake = .35; break;
      case 'ko': this.shake = .3; this.koOrbit = 0; break;
      case 'jump': { const f = P[e.i]; this.burst(f.x, .05, f.z, 10, 0xcfc3b0, 1.6, .4, .4, .1); this.ring(f.x, .03, f.z, 0xffffff, 1.2, true); break; }
      case 'jland': { const f = P[e.i]; this.burst(f.x, .05, f.z, 12, 0xcfc3b0, 1.8, .45, .45, .1); this.shake = Math.max(this.shake, .03); break; }
      case 'step': { const f = P[e.i]; this.burst(f.x, .05, f.z, 6, 0xcccccc, 1, .35, .35, .1); break; }
      case 'armor': { const f = P[e.i]; this.burst(f.x, 1.1, f.z, 16, 0xffaa00, 3, .4, .3); break; }
    }
  }

  ensureModels(S) {
    for (let i = 0; i < 2; i++) {
      const cid = S.p[i].cid;
      // aynı karakter seçildiyse ikinci oyuncu farklı renklerle çıkar
      const alt = i === 1 && S.p[0].cid === cid;
      const key = cid + (alt ? '*' : '');
      if (this.cids[i] === key) continue;
      if (this.models[i]) this.scene.remove(this.models[i].root);
      const c = CHARS[cid];
      const m = buildFighter(alt ? { ...c, col: { ...c.col, ...c.alt } } : c);
      this.scene.add(m.root);
      this.models[i] = m; this.cids[i] = key; this.trails[i].pts.length = 0;
    }
  }

  // Her ekran karesinde çağrılır
  draw(S, view, dt, mode) {
    this.time += dt;
    if (S) {
      this.ensureModels(S);
      for (let i = 0; i < 2; i++) {
        const f = S.p[i], m = this.models[i];
        m.root.visible = true;
        m.update(f, S.p[1 - i], S, this.time, dt);
        this.trails[i].update(m, f, dt, mode === 'fight');
        // vuruş parlaması ve öfke aurası
        this.flash[i] = Math.max(0, this.flash[i] - dt * 9);
        const rg = f.rage ? .35 + Math.sin(this.time * 8) * .2 : 0;
        for (const mt of m.mats) { mt.emissive.setRGB(this.flash[i] * .3 + rg * .45, this.flash[i] * .24, this.flash[i] * .2); if (mt === m.accentMat) mt.emissive.copy(mt.color).multiplyScalar(.6); }
        const au = this.auras[i];
        au.intensity = f.rage ? 6 + Math.sin(this.time * 10) * 3 : 0;
        au.position.set(f.x, 1.2 + f.y, f.z);
        if (f.rage && Math.random() < dt * 25) this.burst(f.x + (Math.random() - .5) * .5, .2 + Math.random() * 1.4, f.z + (Math.random() - .5) * .5, 1, 0xff3a10, .6, .35, .6, -.4);
      }
      if (mode === 'preview') { this.models[1].root.visible = false; this.camPreview(S, dt); }
      else this.camFight(S, view, dt, mode);
    } else {
      for (const m of this.models) if (m) m.root.visible = false;
      this.camMenu(dt);
    }
    for (let k = 0; k < this.bulbs.length; k += 3) this.bulbs[k].scale.setScalar(1 + Math.sin(this.time * 3 + k) * .25);
    this.stepFx(dt);
    const right = this._v1.setFromMatrixColumn(this.cam.matrixWorld, 0), fwd = this._v2.setFromMatrixColumn(this.cam.matrixWorld, 2).negate();
    this.key.target.position.copy(this.cam.position).addScaledVector(fwd, 5);
    this.key.position.copy(this.key.target.position).addScaledVector(right, -4.5).addScaledVector(fwd, -1.5).add({ x: 0, y: 4, z: 0 });
    this.r.render(this.scene, this.cam);
  }

  camFight(S, view, dt, mode) {
    const L = S.p[view], R = S.p[1 - view];
    let dx = R.x - L.x, dz = R.z - L.z;
    const sep = Math.sqrt(dx * dx + dz * dz) || 1;
    dx /= sep; dz /= sep;
    const ix = dz, iz = -dx; // ekrana doğru yön
    const mx = (L.x + R.x) / 2, mz = (L.z + R.z) / 2;
    const portrait = this.cam.aspect < 1.2;
    const top = Math.max(L.y, R.y); // zıplayan ya da havaya kalkan kadrajda kalsın
    let dist = Math.min(10, Math.max(3.25, 2.25 + sep * .82) + top * .55) * (portrait ? 1.5 : 1);
    let h = 1.35 + sep * .07;
    this.zoom = Math.max(0, this.zoom - dt * .8);
    const z = Math.min(1, this.zoom);
    dist *= 1 - z * .35; h -= z * .25;
    let px = mx - ix * dist, pz = mz - iz * dist;
    if (S.phase === 'ko' || S.phase === 'end' || mode === 'preview') {
      this.koOrbit += dt * (mode === 'preview' ? .25 : .35);
      const a = Math.min(this.koOrbit, mode === 'preview' ? 99 : 1.2) * (mode === 'preview' ? 1 : .8);
      const ca = Math.cos(a), sa = Math.sin(a);
      const ox = px - mx, oz = pz - mz;
      px = mx + ox * ca - oz * sa; pz = mz + ox * sa + oz * ca;
      if (mode !== 'preview') { h = 1.1; }
    } else this.koOrbit = 0;
    const k = 1 - Math.pow(.0015, dt);
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (h - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * k;
    this.look.x += (mx - this.look.x) * k; this.look.y += (.95 + top * .42 - this.look.y) * k; this.look.z += (mz - this.look.z) * k;
    this.shake = Math.max(0, this.shake - dt * 1.2);
    const s = this.shake * this.shake * 2.5;
    this.cam.position.set(this.camPos.x + (Math.random() - .5) * s, this.camPos.y + (Math.random() - .5) * s, this.camPos.z + (Math.random() - .5) * s);
    this.cam.lookAt(this.look);
  }

  camPreview(S, dt) {
    const f = S.p[0], wide = this.cam.aspect > 1.2;
    const a = Math.sin(this.time * .4) * .35;
    const phone = wide && innerHeight <= 520, d = phone ? 4.1 : wide ? 4.5 : 5.2;
    const off = wide ? -2 * d * Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect * (phone ? .255 : .185) : 0; // dövüşçü ekranın sağında, panellerin dışında
    this.cam.position.set(f.x + off + Math.sin(a) * d, 1.35, f.z + Math.cos(a) * d);
    this.look.set(f.x + off, wide ? 1.05 : 1.2, f.z);
    this.cam.lookAt(this.look);
  }

  camMenu(dt) {
    const a = this.time * .08;
    this.cam.position.set(Math.sin(a) * 11, 3.2, Math.cos(a) * 11);
    this.look.set(0, 1.2, 0);
    this.cam.lookAt(this.look);
  }
}
