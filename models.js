// Blender'da üretilen gerçekçi karakterleri (models/*.glb) ve dokularını (models/*.webp) yükler,
// her dövüşçü için kendi renkleriyle bir kopya hazırlar.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const DIR = '';
const cache = {}, tex = {};
let envTex = null, lowQ = false;
export function setModelEnv(t) { envTex = t; }
export function setLowQuality(v) { lowQ = v; }
export const hasModel = id => !!cache[id];

export async function loadModels(ids, onProgress) {
  const loader = new GLTFLoader(), tl = new THREE.TextureLoader();
  let done = 0, total = ids.length;
  const tick = () => onProgress && onProgress(Math.min(1, ++done / total));
  const loadTex = (name, srgb) => {
    if (tex[name]) return;
    tex[name] = { t: null }; total++;
    return tl.loadAsync(DIR + name + '.webp').then(t => {
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lowQ ? 2 : 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      tex[name].t = t;
    }).catch(e => console.warn('Doku yüklenemedi:', name, e)).finally(tick);
  };
  await Promise.all(ids.map(async id => {
    try {
      const g = await loader.loadAsync(`${DIR}${id}.glb`);
      const names = new Set();
      g.scene.traverse(o => { if (o.isMesh) names.add(o.material.name = o.material.name.replace(/\.\d{3}$/, '')); });
      await Promise.all([...names].map(n => n.split('#')[1]).filter(t => t && t !== 'None').flatMap(t => [loadTex(t, true), t === 'kargo' && !lowQ ? loadTex('kargo_n', false) : null]));
      cache[id] = g.scene;
    } catch (e) { console.warn('Model yüklenemedi, basit model kullanılacak:', id, e); }
    tick();
  }));
}

const ROUGH = { skin: .58, eye: .12, brow: .8, lash: .8, hair: .5, beard: .75, shirt: .85, pants: .88, shoe: .6, glove: .48, band: .7, belt: .7, accent: .35, wrap: .9 };
function colorFor(kind, col) {
  switch (kind) {
    case 'skin': return col.tint ?? 0xffffff;
    case 'eye': return 0xffffff;
    case 'brow': case 'beard': return col.hair;
    case 'lash': return 0x0c0806;
    case 'band': return col.glove;
    case 'wrap': return 0xeeeae0;
    default: return col[kind] ?? 0xffffff;
  }
}
function makeMat(name, col, hasAO) {
  const [kind, t] = name.split('#'), map = t && tex[t] ? tex[t].t : null;
  const p = { name: kind, color: colorFor(kind, col), roughness: ROUGH[kind] ?? .7, metalness: kind === 'accent' ? .55 : 0, vertexColors: hasAO, map, envMap: envTex, envMapIntensity: kind === 'skin' ? .28 : .5 };
  if (kind === 'hair' || kind === 'beard' || kind === 'brow' || kind === 'lash') {
    p.side = THREE.DoubleSide;
    if (map) { p.alphaTest = kind === 'hair' ? .42 : .3; if (kind !== 'hair') { p.transparent = true; p.depthWrite = false; p.alphaTest = .05; } }
  } else if (kind !== 'skin' && kind !== 'eye') p.side = THREE.DoubleSide;
  if (t === 'kargo' && tex.kargo_n && tex.kargo_n.t) p.normalMap = tex.kargo_n.t;
  if (kind === 'skin' && map && !lowQ) { p.bumpMap = map; p.bumpScale = 1.6; }
  if (lowQ) return new THREE.MeshStandardMaterial(p);
  if (kind === 'skin') return new THREE.MeshPhysicalMaterial({ ...p, sheen: .25, sheenRoughness: .55, sheenColor: new THREE.Color(.9, .42, .3), specularIntensity: .5 });
  if (kind === 'eye') return new THREE.MeshPhysicalMaterial({ ...p, clearcoat: 1, clearcoatRoughness: .05 });
  if (kind === 'shirt' || kind === 'pants') return new THREE.MeshPhysicalMaterial({ ...p, sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color(p.color).lerp(new THREE.Color(1, 1, 1), .25), specularIntensity: .3 });
  return new THREE.MeshStandardMaterial(p);
}

// Modelin bir kopyasını, bu dövüşçünün renkleriyle döndürür
export function makeSkinned(id, col) {
  const src = cache[id];
  if (!src) return null;
  const obj = cloneSkinned(src), mats = {}, bones = {};
  obj.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) {
      o.frustumCulled = false;
      const name = o.material.name || '', kind = name.split('#')[0];
      o.castShadow = kind !== 'lash' && kind !== 'brow'; o.receiveShadow = !lowQ;
      if (!mats[name]) mats[name] = makeMat(name, col, !!o.geometry.attributes.color);
      o.material = mats[name];
      if (kind === 'brow' || kind === 'beard') o.renderOrder = 1;
      if (kind === 'lash') o.renderOrder = 2;
    }
  });
  const list = Object.values(mats);
  return { obj, bones, mats: list, accentMat: list.find(m => m.name === 'accent') || null };
}
