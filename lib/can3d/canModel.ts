// Canette modélisée dans Blender (slim 33 cl) : corps imprimé + métal (couvercle, languette, fond).
// Un seul fichier pour toute la gamme ; chaque saveur ne change que l'étiquette (lib/can3d/labels.ts).
// Mêmes repères que l'ancienne canette : rayon ≈ 1, posée à y = -2,61, sommet à y = 2,72, face avant vers +z.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const URL = "/models/canette.v3.glb";
type Source = Record<string, THREE.BufferGeometry>;
let source: Promise<Source> | null = null;

function loadSource() {
  source ??= new GLTFLoader().loadAsync(URL).then((gltf) => {
    const out: Source = {};
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = m.geometry;
      // glTF compte v vers le bas ; nos étiquettes (canvas) sont dans le sens habituel de three.js
      const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
      if (uv) for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      out[m.name] = g;
    });
    return out;
  }).catch((e) => {
    source = null; // un nouvel essai reste possible (réseau instable)
    throw e;
  });
  return source;
}

/** Télécharge le modèle à l'avance (écran de chargement du site) */
export const preloadCan = () => loadSource().then(() => undefined);

/**
 * Géométries d'une canette pour une scène. Elles sont rendues tout de suite, vides, puis remplies
 * dès que le modèle est chargé : les maillages peuvent donc être créés sans attendre.
 * `low` : version légère, pour les canettes nombreuses ou lointaines (palette, rayon).
 */
export function canGeometry(low = false) {
  const body = new THREE.BufferGeometry();
  const metal = new THREE.BufferGeometry();
  /** Couvercle et fond un peu simplifiés, pour les canettes qui ne sont pas au premier plan */
  const metalMid = new THREE.BufferGeometry();
  let disposed = false;
  const ready = loadSource().then((src) => {
    if (disposed) return;
    body.copy(src[low ? "BodyLow" : "Body"]);
    metal.copy(src[low ? "MetalLow" : "Metal"]);
    if (!low) metalMid.copy(src.MetalMid);
  });
  return {
    body,
    metal,
    metalMid,
    ready,
    dispose() {
      disposed = true;
      body.dispose();
      metal.dispose();
      metalMid.dispose();
    },
  };
}
