"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { rememberSide } from "@/lib/audience";

export type Audience = "particulier" | "pro";

const Ctx = createContext<{ side: Audience; setSide: (s: Audience) => void } | null>(null);

/**
 * Choix « Particulier / Pro » partagé par l'accueil (interrupteur en haut, offre en dessous).
 * Un lien vers /#offre-pro ouvre directement l'accueil côté Pro, sur l'offre pro.
 */
export function AudienceProvider({ children }: { children: ReactNode }) {
  const [side, setSideState] = useState<Audience>("particulier");
  const setSide = useCallback((s: Audience) => {
    setSideState(s);
    rememberSide(s);
  }, []);

  useEffect(() => {
    // Au rafraîchissement, l'accueil repart du haut (voir HomeTop) : on ne redescend pas vers l'offre pro
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    let first = nav?.type === "reload" || nav?.type === "back_forward";
    const go = () => {
      if (first) { first = false; return; }
      if (window.location.hash !== "#offre-pro") return;
      setSide("pro");
      // l'offre pro n'existe qu'une fois le côté Pro affiché : on attend son rendu pour y descendre
      let tries = 0;
      const seek = () => {
        const el = document.getElementById("offre-pro");
        if (el) el.scrollIntoView({ block: "start" });
        else if (tries++ < 30) requestAnimationFrame(seek);
      };
      requestAnimationFrame(seek);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [setSide]);

  return <Ctx.Provider value={{ side, setSide }}>{children}</Ctx.Provider>;
}

export const useAudience = () => useContext(Ctx);
