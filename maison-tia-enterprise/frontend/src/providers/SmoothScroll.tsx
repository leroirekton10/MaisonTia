"use client";

import { type ReactNode, useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger);

export default function SmoothScroll({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();

  useEffect(() => {
    // Mouvement réduit : défilement natif du navigateur, sans inertie.
    if (reduced) return;

    // 1. Initialisation Lenis ultra-fluide sans blocage
    const lenis = new Lenis({
      autoRaf: false,
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.0,
    });

    // 2. Synchronisation précise Lenis ➔ GSAP ScrollTrigger
    const onScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on("scroll", onScroll);

    // 3. Boucle d'animation unifiée dans le ticker GSAP
    const onTicker = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(onTicker);
    gsap.ticker.lagSmoothing(0);

    // 4. Rafraîchissement initial de ScrollTrigger
    ScrollTrigger.refresh();

    // 5. Nettoyage strict des écouteurs et destruction propre
    return () => {
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(onTicker);
      lenis.destroy();
      // Chaque composant détruit ses propres ScrollTriggers ; on ne tue pas ceux des autres.
      gsap.ticker.lagSmoothing(500, 33);
    };
  }, [reduced]);

  return <>{children}</>;
}
