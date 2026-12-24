// Matières de la canette : encre métallisée vernie et aluminium poli, éclairés par un studio photo virtuel.
// Le studio ne sert qu'aux canettes (envMap des matières) ; les fruits gardent l'éclairage général de la scène.
// Il est calculé une seule fois au démarrage : ces reflets ne coûtent rien de plus à chaque image.
import * as THREE from "three";

/** Boîte grise, longues boîtes à lumière verticales (reflets étirés sur le fût), plafond et sol clairs */
function studioScene() {
  const s = new THREE.Scene();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mats: THREE.Material[] = [];
  const box = (p: [number, number, number], size: [number, number, number], level: number, side: THREE.Side = THREE.DoubleSide) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(level), side });
    mats.push(m);
    const o = new THREE.Mesh(geo, m);
    o.position.set(...p);
    o.scale.set(...size);
    o.lookAt(0, p[1], 0);
    s.add(o);
  };
  box([0, 0, 0.001], [30, 30, 30], 0.13, THREE.BackSide); // fond du studio
  box([-7, 1, 5.5], [1.7, 13, 0.1], 7); // grande boîte à gauche
  box([-9.5, 1, 1], [0.7, 13, 0.1], 5); // liseré gauche
  box([8, 1, 3.5], [0.9, 13, 0.1], 6); // bande à droite
  box([9.5, 1, -2], [1.6, 13, 0.1], 5); // contre-jour droit
  box([1.5, 5, 10], [2.5, 2, 0.1], 0.9); // face, douce
  const flat = (y: number, w: number, level: number) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(level) });
    mats.push(m);
    const o = new THREE.Mesh(geo, m);
    o.position.y = y;
    o.scale.set(w, 0.1, w);
    s.add(o);
  };
  flat(12, 5, 5); // plafond : éclaire le couvercle
  flat(-12, 12, 0.75); // sol : le dessous de la canette ne vire pas au noir
  return { scene: s, dispose: () => { geo.dispose(); mats.forEach((m) => m.dispose()); } };
}

export function canMaterials(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = studioScene();
  const env = pmrem.fromScene(studio.scene, 0.008);
  studio.dispose();
  pmrem.dispose();
  return {
    /** Aluminium poli : couvercle, languette, fond */
    metal: () => new THREE.MeshStandardMaterial({ color: 0xe6e8ec, metalness: 1, roughness: 0.17, envMap: env.texture, envMapIntensity: 1 }),
    /** Corps imprimé : la couleur laisse voir le métal, le blanc et le jaune du logo restent opaques ; vernis brillant */
    body: (color: THREE.ColorRepresentation) => {
      const m = new THREE.MeshPhysicalMaterial({
        color, metalness: 0.68, roughness: 0.27, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env.texture, envMapIntensity: 1,
      });
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
          float encre = smoothstep(0.45, 0.85, max(min(diffuseColor.r, diffuseColor.g), 0.0));
          metalnessFactor *= 1.0 - 0.8 * encre;`
        );
      };
      m.customProgramCacheKey = () => "dada-canette";
      return m;
    },
    dispose: () => env.dispose(),
  };
}
