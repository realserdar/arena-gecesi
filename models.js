// Blender'da üretilen karakter modellerini (models/*.glb) yükler ve her dövüşçü için bir kopya hazırlar.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const cache = {};

export async function loadModels(ids, onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(ids.map(id => loader.loadAsync(`${id}.glb`).then(g => { cache[id] = g.scene; })
    .catch(e => console.warn('Model yüklenemedi, basit model kullanılacak:', id, e))
    .finally(() => onProgress && onProgress(++done / ids.length))));
}

export const hasModel = id => !!cache[id];

let envTex = null, lowQ = false;
export function setModelEnv(t) { envTex = t; }
export function setLowQuality(v) { lowQ = v; }

const CLOTH = new Set(['shirt', 'pants', 'band', 'wrap', 'belt', 'stubble']);
function makeMat(name, color, hasAO) {
  const base = { name, color, vertexColors: hasAO, envMap: envTex, envMapIntensity: .55 };
  const c = new THREE.Color(color);
  // telefonlarda gölgelendirici (shader) yükünü azalt: fiziksel malzeme yerine standart malzeme
  if (lowQ) return new THREE.MeshStandardMaterial({ ...base, roughness: ROUGH[name] ?? (CLOTH.has(name) ? .8 : .55), metalness: name === 'accent' ? .2 : .02 });
  if (name === 'skin' || name === 'lips') {
    // ten: yumuşak kenar ışığı (sheen) ile alt yüzey saçılmasına benzer sıcaklık
    return new THREE.MeshPhysicalMaterial({ ...base, roughness: name === 'lips' ? .38 : .52, sheen: .22, sheenRoughness: .6,
      sheenColor: new THREE.Color(.9, .4, .3), specularIntensity: .4, envMapIntensity: .3 });
  }
  if (name === 'sclera' || name === 'iris' || name === 'dark') {
    return new THREE.MeshPhysicalMaterial({ ...base, roughness: .35, clearcoat: 1, clearcoatRoughness: .04 });
  }
  if (name === 'hair') {
    return new THREE.MeshPhysicalMaterial({ ...base, roughness: .5, sheen: .7, sheenRoughness: .35,
      sheenColor: c.clone().lerp(new THREE.Color(1, 1, 1), .35), specularIntensity: .6 });
  }
  if (CLOTH.has(name)) {
    return new THREE.MeshPhysicalMaterial({ ...base, roughness: ROUGH[name] ?? .8, sheen: .8, sheenRoughness: .5,
      sheenColor: c.clone().lerp(new THREE.Color(1, 1, 1), .25), specularIntensity: .25 });
  }
  return new THREE.MeshStandardMaterial({ ...base, roughness: ROUGH[name] ?? .6, metalness: name === 'accent' ? .2 : .02 });
}

const ROUGH = { skin: .5, shirt: .7, pants: .78, glove: .35, hair: .6, belt: .55, shoe: .4, sole: .6, accent: .4, white: .35, dark: .2, iris: .25, mouth: .6, band: .6, stubble: .95, wrap: .85 };

function colorFor(name, col) {
  switch (name) {
    case 'white': return 0xf4f4f4;
    case 'dark': return 0x080808;
    case 'mouth': return 0x6b2323;
    case 'wrap': return 0xeeeae0;
    case 'band': return col.glove;
    case 'iris': return col.eye ?? 0x3a2618;
    case 'sclera': return 0xf2ede6;
    case 'lash': return 0x120c0a;
    case 'lips': return new THREE.Color(col.skin).lerp(new THREE.Color(0xa8505a), .42).getHex();
    case 'sole': return col.sole ?? 0xe8e8e8;
    case 'stubble': return new THREE.Color(col.skin).lerp(new THREE.Color(col.hair), .25).multiplyScalar(.72).getHex();
    default: return col[name] ?? 0xff00ff;
  }
}

// Modelin bir kopyasını, bu dövüşçünün renkleriyle döndürür
export function makeSkinned(id, col) {
  const src = cache[id];
  if (!src) return null;
  const obj = cloneSkinned(src);
  const mats = {};
  const bones = {};
  obj.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
      const name = (o.material.name || '').split('.')[0];
      if (!mats[name]) mats[name] = makeMat(name, colorFor(name, col), !!o.geometry.attributes.color);
      o.material = mats[name];
    }
  });
  return { obj, bones, mats: Object.values(mats), accentMat: mats.accent || null };
}
