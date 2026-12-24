import { preload } from "react-dom";
import HomeCarousel from "@/components/HomeCarousel";
import HomeShop from "@/components/HomeShop";
import { AudienceProvider } from "@/components/AudienceContext";
import OnlyParticulier from "@/components/OnlyParticulier";
import Collabs from "@/components/Collabs";

export default function Home() {
  // le modèle de la canette est demandé dès l'ouverture, sans attendre le moteur 3D
  preload("/models/canette.v3.glb", { as: "fetch", crossOrigin: "anonymous" });
  return (
    <>
      <main>
        <AudienceProvider>
          <HomeCarousel />
          <HomeShop />
          {/* Les collabs ne s'affichent qu'en mode Particulier */}
          <OnlyParticulier>
            <Collabs />
          </OnlyParticulier>
        </AudienceProvider>
      </main>
    </>
  );
}
