// Étiquettes dépliées des canettes (face avant centrée à u = 0,25), dans public/labels/v2.
//  - fichier en hauteur : une seule face, dupliquée pour couvrir tout le tour de la canette ;
//  - fichier en largeur : tour complet à 360° (Cola, Cola Zero, Cola Cherry, Lemon), utilisé tel quel.
// Téléphones et petites tablettes : version réduite (dossier « m »), plus légère à télécharger et en mémoire.
import type { Flavor } from "@/lib/flavors";
import { isLightDevice } from "./perf";

export type LabelImage = HTMLCanvasElement | HTMLImageElement;
const cache = new Map<string, Promise<LabelImage>>();

async function load(slug: string, hd: boolean): Promise<LabelImage> {
  const im = new Image();
  im.src = `/labels/v2/${isLightDevice() ? (hd ? "" : "m/") : hd ? "hd/" : ""}${slug}.webp`;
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

/** Image de l'étiquette d'une saveur (mise en cache) ; `hd` : pleine définition, pour la canette au premier plan */
export function getLabelImage(f: Flavor, hd = false) {
  const key = f.slug + (hd ? "@hd" : "");
  let p = cache.get(key);
  if (!p) {
    p = load(f.slug, hd);
    p.catch(() => cache.delete(key)); // un nouvel essai reste possible (réseau instable)
    cache.set(key, p);
  }
  return p;
}
