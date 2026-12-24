"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FLAVORS, NEW_RELEASE, flavorHref } from "@/lib/flavors";
import CanFill from "@/components/CanFill";

/**
 * Écran de chargement au démarrage (ou au rafraîchissement) du site :
 * la canette Dada se remplit de boisson, son logo s'allume à mesure que le niveau monte.
 * Sur l'accueil, elle est placée exactement comme la canette 3D du centre : à la fin, l'une se fond dans l'autre.
 *
 * Seul l'essentiel est attendu : la canette du centre (modèle, étiquette, matières prêtes) et les polices.
 * Le reste (12 autres canettes, fruits, pages suivantes) se prépare ensuite, sans retarder l'ouverture.
 * Le niveau de remplissage suit l'avancement réel. L'écran ne réapparaît pas lors de la navigation interne.
 */
const MAX_WAIT_MS = 9000; // au-delà, on montre le site quoi qu'il arrive
const MIN_SHOW_MS = 1300; // le temps de voir le remplissage
const FULL_MS = 620; // canette pleine : l'éclat du logo
const FADE_MS = 1500; // durée totale du fondu (voir .site-loader.is-done)

/** Pages préchargées pendant le chargement (navigation instantanée ensuite) */
const ROUTES = ["/boutique", "/professionnels", "/notre-histoire", "/collaborations", "/actualites", "/panier"];

export default function SiteLoader() {
  const router = useRouter();
  const [gone, setGone] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    document.documentElement.classList.add("is-loading");

    const t0 = performance.now();
    let alive = true;

    // ——— Tâches suivies (avec leur poids dans la jauge) ———
    const home = window.location.pathname === "/";
    if (!home) root.classList.add("is-inner"); // pas de canette 3D à rejoindre : simple fondu
    let fontsOk = false, modelOk = false, labelOk = !home;
    document.fonts?.ready.catch(() => undefined).then(() => { fontsOk = true; });
    import("@/lib/can3d/canModel").then(({ preloadCan }) => preloadCan()).catch(() => undefined).finally(() => { modelOk = true; });
    if (home) {
      const center = FLAVORS.find((f) => f.slug === NEW_RELEASE) ?? FLAVORS[0];
      import("@/lib/can3d/labels").then(({ getLabelImage }) => getLabelImage(center, true)).catch(() => undefined).finally(() => { labelOk = true; });
    }

    const sceneOk = () => {
      // seulement les scènes réellement affichées
      const scenes = [...document.querySelectorAll<HTMLCanvasElement>(".ribbon-canvas, .launch-canvas, .sx-canvas")].filter((c) => c.offsetParent !== null && c.clientWidth > 0);
      return scenes.every((c) => c.classList.contains("is-ready"));
    };

    // Préchargement de fond, sans retarder l'ouverture : pages principales, fiches produits, modules 3D pro
    // Sur mobile ou connexion lente : on ne précharge que l'essentiel (moins de données, moins de mémoire)
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const light = window.innerWidth < 900 || !!conn?.saveData || /2g|3g/.test(conn?.effectiveType ?? "");
    const warm = window.setTimeout(() => {
      ROUTES.forEach((r) => router.prefetch(r));
      if (light) return;
      FLAVORS.forEach((f) => router.prefetch(flavorHref(f.slug)));
      import("@/lib/can3d/showcase").catch(() => undefined);
      import("@/lib/can3d/pallet").catch(() => undefined);
      import("@/lib/can3d/fridge").catch(() => undefined);
    }, 3500);

    const progress = () => (fontsOk ? 0.15 : 0) + (modelOk ? 0.25 : 0) + (labelOk ? 0.2 : 0) + (sceneOk() ? 0.4 : 0);

    let shown = 0; // niveau affiché (0 → 1)
    let finishing = false;
    let timer = 0;

    const finish = () => {
      if (finishing || !alive) return;
      finishing = true;
      root.style.setProperty("--lvl", "1");
      root.classList.add("is-full"); // l'étiquette apparaît, le logo s'illumine
      window.setTimeout(() => {
        if (!alive) return;
        root.classList.add("is-done"); // le noir s'efface, puis la canette se fond dans la 3D
        document.documentElement.classList.remove("is-loading");
        window.setTimeout(() => alive && setGone(true), FADE_MS);
      }, FULL_MS);
    };

    const STEP = 60; // le niveau est recalculé ~16 fois par seconde ; le CSS lisse le mouvement entre deux
    const tick = (now: number) => {
      const t = now - t0;
      const real = progress();
      const allOk = real >= 0.999 || t > MAX_WAIT_MS;
      // La jauge suit l'avancement réel (avec un léger frémissement quand elle attend), sans jamais mentir sur la fin
      const target = allOk ? 1 : Math.min(0.93, Math.max(0.1, real) + 0.05 * (1 - Math.exp(-t / 2500)));
      const pace = allOk ? STEP / Math.max(320, MIN_SHOW_MS - t) : 0;
      shown = allOk ? Math.min(1, shown + Math.max((1 - shown) * 0.16, pace * (1 - shown))) : shown + (target - shown) * 0.14;
      if (allOk && t > MIN_SHOW_MS && shown > 0.985) shown = 1;
      root.style.setProperty("--lvl", shown.toFixed(3));
      if (pctRef.current) pctRef.current.textContent = `${Math.round(shown * 100)}`;
      if (shown >= 1) {
        window.setTimeout(finish, 120);
        return;
      }
      schedule();
    };
    // Minuteur plutôt que requestAnimationFrame : le chargement avance même si l'affichage est suspendu
    const schedule = () => {
      timer = window.setTimeout(() => tick(performance.now()), STEP) as unknown as number;
    };
    schedule();
    // Filet de sécurité : le site s'affiche quoi qu'il arrive
    const safety = window.setTimeout(finish, MAX_WAIT_MS + 1500);

    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearTimeout(safety);
      window.clearTimeout(warm);
      document.documentElement.classList.remove("is-loading");
    };
  }, []);

  if (gone) return null;

  return (
    <div ref={rootRef} className="site-loader" role="status" aria-live="polite" aria-label="Chargement du site Dada Drinks">
      <div className="site-loader-bg" aria-hidden="true"><div className="site-loader-glow" /></div>
      <div className="site-loader-stage" aria-hidden="true"><CanFill /></div>
      <p className="site-loader-text">
        Ça se remplit… <span ref={pctRef}>0</span>&nbsp;%
      </p>
    </div>
  );
}
