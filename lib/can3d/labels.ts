// Étiquettes dépliées des canettes (face avant centrée à u = 0,25), dans public/labels/v2.
//  - fichier en hauteur : une seule face, dupliquée pour couvrir tout le tour de la canette ;
//  - fichier en largeur : tour complet à 360° (Cola, Cola Zero, Cola Cherry, Lemon), utilisé tel quel.
// Téléphones et petites tablettes : version réduite (dossier « m »), plus légère à télécharger et en mémoire.
import type { Flavor } from "@/lib/flavors";
import { isLightDevice } from "./perf";

export type LabelImage = HTMLCanvasElement | HTMLImageElement;
const cache = new Map<string, Promise<LabelImage>>();

async function load(slug: string): Promise<LabelImage> {
  const im = new Image();
  im.src = `/labels/v2/${isLightDevice() ? "m/" : ""}${slug}.webp`;
  await im.decode();
  if (im.width > im.height) return im;
  const c = document.createElement("canvas");
  c.width = im.width * 2;
  c.height = im.height;
  const g = c.getContext("2d")!;
  g.drawImage(im, 0, 0);
  g.drawImage(im, im.width, 0);
  return c;
}

/** Image de l'étiquette d'une saveur (mise en cache) */
export function getLabelImage(f: Flavor) {
  let p = cache.get(f.slug);
  if (!p) {
    p = load(f.slug);
    p.catch(() => cache.delete(f.slug)); // un nouvel essai reste possible (réseau instable)
    cache.set(f.slug, p);
  }
  return p;
}
