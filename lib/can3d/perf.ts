// Réglages de performance communs à toutes les scènes 3D.
import * as THREE from "three";

/** Téléphones, petites tablettes et machines modestes */
export const isLightDevice = () =>
  window.innerWidth < 900 || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

/** Nombre de segments d'une forme : moins de facettes sur les appareils légers, sans changer la silhouette */
export const seg = (n: number, floor = 8) => Math.max(floor, Math.round(n * (isLightDevice() ? 0.45 : 0.6)));

export function createRenderer(canvas: HTMLCanvasElement, card = false) {
  const small = window.innerWidth < 900;
  const max = small ? (card ? 1.25 : 1.4) : 1.6;
  const ratio = Math.min(window.devicePixelRatio, max);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, alpha: true, stencil: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  return renderer;
}

/**
 * Surveille la fluidité : sous ~45 images/s, la définition baisse par paliers (3 au plus).
 * Si un palier n'apporte rien (écran bridé à 30 images/s, par exemple), on revient en arrière et on s'arrête.
 * À appeler à chaque image dessinée.
 */
export function createGovernor(renderer: THREE.WebGLRenderer) {
  let last = 0, n = 0, sum = 0, wait = 40, steps = 0, before = 0, done = false;
  return () => {
    if (done) return;
    const now = performance.now(), dt = now - last;
    last = now;
    if (dt > 250) return; // onglet ou section masqués
    if (wait > 0) { wait--; return; }
    sum += dt;
    if (++n < 45) return;
    const avg = sum / n;
    n = sum = 0;
    const ratio = renderer.getPixelRatio();
    if (before && avg > before * 0.93) {
      renderer.setPixelRatio(ratio / 0.8);
      done = true;
    } else if (avg > 22 && steps < 3 && ratio * 0.8 >= 0.7) {
      before = avg;
      steps++;
      wait = 20;
      renderer.setPixelRatio(ratio * 0.8);
    } else before = 0;
  };
}
