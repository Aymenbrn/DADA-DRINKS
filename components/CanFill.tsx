/**
 * Canette Dada abstraite qui se remplit de boisson : une silhouette de lumière et le logo, parfaitement net.
 * Les tracés (public/loader/*.svg) sont projetés avec la caméra et la pose de la canette 3D de l'accueil : ils s'y superposent.
 * Le niveau est piloté par la variable CSS --lvl (0 → 1) ; avec `loop`, le remplissage tourne en boucle, sans script.
 */
/* eslint-disable @next/next/no-img-element */
const BUBBLES = Array.from({ length: 10 }, (_, i) => ({
  left: `${(i * 53) % 90 + 4}%`,
  width: 4 + (i % 4) * 3,
  height: 4 + (i % 4) * 3,
  animationDelay: `${-((i * 0.47) % 3)}s`,
  animationDuration: `${2 + (i % 5) * 0.4}s`,
}));
const WAVE = "M0 12 C25 0 50 0 75 12 S125 24 150 12 S200 0 225 12 S275 24 300 12 S350 0 375 12 S425 24 450 12 S500 0 525 12 S575 24 600 12 V40 H0Z";

export default function CanFill({ loop = false }: { loop?: boolean }) {
  return (
    <div className={`canfill${loop ? " is-loop" : ""}`} aria-hidden="true">
      <div className="canfill-mask">
        <div className="canfill-liquid">
          <svg className="canfill-wave is-back" viewBox="0 0 600 40" preserveAspectRatio="none"><path d={WAVE} /></svg>
          <svg className="canfill-wave" viewBox="0 0 600 40" preserveAspectRatio="none"><path d={WAVE} /></svg>
          <div className="canfill-drink">
            {BUBBLES.map((style, i) => <i key={i} style={style} />)}
          </div>
        </div>
      </div>
      <img className="canfill-lines" src="/loader/canette-traits.svg" alt="" fetchPriority="high" />
      <img className="canfill-logo is-dim" src="/loader/canette-logo.svg" alt="" fetchPriority="high" />
      <div className="canfill-lit">
        <div>
          <img className="canfill-logo is-halo" src="/loader/canette-logo.svg" alt="" />
          <img className="canfill-logo" src="/loader/canette-logo.svg" alt="" />
        </div>
      </div>
      <img className="canfill-logo is-flash" src="/loader/canette-logo.svg" alt="" />
    </div>
  );
}
