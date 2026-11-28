"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Accueil : on repart toujours du haut de la page —
 * au démarrage du site, à chaque rafraîchissement et quand on y revient par un lien
 * (sauf lien vers une section précise, ex. « /#saveurs »).
 */
export default function HomeTop() {
  const pathname = usePathname();

  // Démarrage / rafraîchissement : le navigateur ne restaure plus l'ancienne position
  useEffect(() => {
    if (location.pathname !== "/") return;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const reload = nav?.type === "reload" || nav?.type === "back_forward";
    if (location.hash && reload) history.replaceState(null, "", "/"); // l'ancre ne doit pas faire redescendre
    if (location.hash && !reload) return; // lien externe vers une section : on la respecte
    const top = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    top();
    requestAnimationFrame(top);
    const t = window.setTimeout(top, 120);
    return () => window.clearTimeout(t);
  }, []);

  // Retour sur l'accueil par un lien (logo, menu…) : en haut
  useEffect(() => {
    // seul l'accueil ignore l'ancienne position ; les autres pages gardent le comportement normal du navigateur
    if ("scrollRestoration" in history) history.scrollRestoration = pathname === "/" ? "manual" : "auto";
    if (pathname !== "/" || location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return null;
}
