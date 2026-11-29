import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { useReducedMotion } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger);

interface FrameScrubberProps {
  frameCount?: number;
  /** Modèle de chemin ; {set} vaut « desktop » ou « mobile », %d le numéro d'image. */
  imagePath?: string;
}

const FETCH_CONCURRENCY = 6;
const BITMAP_CACHE_SIZE = 16;

/** Choisit la série d'images : plus légère sur petit écran ou en mode économie de données. */
function pickFrameSet(): 'desktop' | 'mobile' {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  return saveData || window.matchMedia('(max-width: 768px)').matches ? 'mobile' : 'desktop';
}

/**
 * Séquence d'images pilotée par le défilement.
 *
 * Performance : les images (WebP compressées) sont téléchargées en parallèle seulement à l'approche
 * de la section, gardées compressées en mémoire, et décodées à la demande avec createImageBitmap
 * dans un petit cache. Décoder les 100 images d'un coup coûtait environ 2,6 Go de mémoire.
 */
export default function FrameScrubber(props: FrameScrubberProps) {
  // Mouvement réduit : une seule image fixe, la séquence n'est pas téléchargée.
  return useReducedMotion() ? <StaticFrame /> : <AnimatedFrameScrubber {...props} />;
}

function StaticFrame() {
  return (
    <section className="relative w-full h-svh overflow-hidden bg-[#030303]">
      <picture>
        <source media="(max-width: 768px)" srcSet="/assets/frames/hero-v2/mobile/frame_50.webp" />
        <img
          src="/assets/frames/hero-v2/desktop/frame_50.webp"
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-60"
          loading="lazy"
          decoding="async"
        />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-t from-[#030303] via-transparent to-[#030303]/70 pointer-events-none" />
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center z-10">
        <h2 className="font-serif text-4xl sm:text-7xl text-[#FDFBF7] font-light max-w-4xl leading-[1.1] mb-4">
          L'Alliance de la <br />
          <span className="gold-gradient-text italic font-serif">Pureté &amp; du Geste</span>
        </h2>
        <p className="text-xs sm:text-sm text-[#FDFBF7]/70 font-light tracking-widest uppercase">
          Savoir-faire éco-responsable &amp; orfèvrerie marocaine
        </p>
      </div>
    </section>
  );
}

function AnimatedFrameScrubber({
  frameCount = 100,
  imagePath = "/assets/frames/hero-v2/{set}/frame_%d.webp",
}: FrameScrubberProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blobsRef = useRef<(Blob | undefined)[]>([]);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const [loadedCount, setLoadedCount] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);

  // Smooth lerp frame state
  const targetFrameRef = useRef(0);
  const currentFrameRef = useRef(0);

  // 0. Ne commencer le téléchargement qu'à l'approche de la section.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!('IntersectionObserver' in window)) {
      setShouldLoad(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoad(true);
          io.disconnect();
        }
      },
      { rootMargin: '150% 0px' },
    );
    io.observe(container);
    return () => io.disconnect();
  }, []);

  // 1. Téléchargement parallèle (par lots) des images compressées.
  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    const set = pickFrameSet();
    const blobs: (Blob | undefined)[] = new Array(frameCount);
    blobsRef.current = blobs;
    let next = 0;
    let done = 0;

    const worker = async () => {
      while (next < frameCount && !controller.signal.aborted) {
        const index = next++;
        const url = imagePath.replace('{set}', set).replace('%d', String(index + 1));
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (res.ok) blobs[index] = await res.blob();
        } catch {
          // Image manquante ou téléchargement interrompu : l'image voisine sera affichée.
        }
        done++;
        setLoadedCount(done);
        if (index === 0 && blobs[0]) setIsReady(true);
      }
    };

    Promise.all(Array.from({ length: FETCH_CONCURRENCY }, worker)).then(() => {
      if (!controller.signal.aborted) setIsReady(true);
    });

    return () => controller.abort();
  }, [shouldLoad, frameCount, imagePath]);

  // 2. Rendu : décodage à la demande, boucle active seulement quand il y a quelque chose à dessiner.
  useEffect(() => {
    if (!isReady) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    const sticky = stickyRef.current;
    if (!canvas || !container || !sticky) return;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const cache = new Map<number, ImageBitmap | HTMLImageElement>();
    const pending = new Set<number>();
    let animFrameId = 0;
    let lastRenderedFrame = -1;
    let disposed = false;

    const decode = async (index: number) => {
      const blob = blobsRef.current[index];
      if (!blob || cache.has(index) || pending.has(index)) return;
      pending.add(index);
      try {
        let image: ImageBitmap | HTMLImageElement;
        if ('createImageBitmap' in window) {
          image = await createImageBitmap(blob);
        } else {
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.src = url;
          await img.decode();
          URL.revokeObjectURL(url);
          image = img;
        }
        if (disposed) {
          if ('close' in image) image.close();
          return;
        }
        cache.set(index, image);
        // Cache borné : on libère l'image la plus ancienne.
        if (cache.size > BITMAP_CACHE_SIZE) {
          const oldest = cache.keys().next().value as number;
          const evicted = cache.get(oldest);
          cache.delete(oldest);
          if (evicted && 'close' in evicted) evicted.close();
        }
        lastRenderedFrame = -1;
        requestRender();
      } catch {
        // Image illisible : ignorée.
      } finally {
        pending.delete(index);
      }
    };

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(sticky.clientWidth * dpr);
      canvas.height = Math.round(sticky.clientHeight * dpr);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      lastRenderedFrame = -1;
      requestRender();
    };

    const drawFrame = (frameIdx: number): boolean => {
      // Image demandée, sinon la plus proche déjà décodée.
      let image = cache.get(frameIdx);
      if (!image) {
        let best = -1;
        for (const k of cache.keys()) if (best === -1 || Math.abs(k - frameIdx) < Math.abs(best - frameIdx)) best = k;
        image = best >= 0 ? cache.get(best) : undefined;
      }
      if (!image) return false;

      const iw = image.width;
      const ih = image.height;
      const cw = canvas.width;
      const ch = canvas.height;
      const ratio = Math.max(cw / iw, ch / ih);
      const drawW = iw * ratio;
      const drawH = ih * ratio;

      ctx.fillStyle = "#030303";
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(image, (cw - drawW) / 2, (ch - drawH) / 2, drawW, drawH);
      return cache.has(frameIdx);
    };

    const renderLoop = () => {
      animFrameId = 0;
      const diff = targetFrameRef.current - currentFrameRef.current;
      currentFrameRef.current += diff * 0.15;
      if (Math.abs(diff) < 0.01) currentFrameRef.current = targetFrameRef.current;

      const total = blobsRef.current.length;
      const roundedFrame = Math.min(total - 1, Math.max(0, Math.round(currentFrameRef.current)));

      // Préparer l'image courante et ses voisines.
      for (let k = -2; k <= 2; k++) {
        const n = roundedFrame + k;
        if (n >= 0 && n < total) void decode(n);
      }

      if (roundedFrame !== lastRenderedFrame) {
        if (drawFrame(roundedFrame)) lastRenderedFrame = roundedFrame;
      }

      // La boucle s'arrête dès que l'image affichée a rejoint la cible.
      if (currentFrameRef.current !== targetFrameRef.current || lastRenderedFrame !== roundedFrame) {
        requestRender();
      }
    };

    function requestRender() {
      if (!animFrameId && !disposed) animFrameId = requestAnimationFrame(renderLoop);
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // ── Non-blocking Native Sticky ScrollTrigger ──
    // Uses natural container scroll range with CSS sticky. Zero wheel hijacking, zero freezing.
    const st = ScrollTrigger.create({
      trigger: container,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.3,
      onUpdate: (self) => {
        const progress = self.progress;
        targetFrameRef.current = progress * (blobsRef.current.length - 1);
        requestRender();

        // Update progress bar
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${progress})`;
        }

        // Animate overlay text based on progress
        if (overlayRef.current) {
          const children = overlayRef.current.children;

          // Title badge: visible 0–80%
          const badge = children[0] as HTMLElement;
          if (badge) {
            const badgeOpacity =
              progress < 0.1
                ? progress / 0.1
                : progress > 0.85
                ? 1 - (progress - 0.85) / 0.15
                : 1;
            badge.style.opacity = String(Math.max(0, badgeOpacity));
            badge.style.transform = `translateY(${(1 - Math.min(1, progress / 0.1)) * 15}px)`;
          }

          // Main heading: visible 5–90%
          const heading = children[1] as HTMLElement;
          if (heading) {
            const headingOpacity =
              progress < 0.08
                ? (progress - 0.02) / 0.06
                : progress > 0.88
                ? 1 - (progress - 0.88) / 0.12
                : 1;
            heading.style.opacity = String(Math.max(0, headingOpacity));
            heading.style.transform = `translateY(${(1 - Math.min(1, Math.max(0, progress - 0.02) / 0.08)) * 20}px)`;
          }

          // Subtitle: visible 10–92%
          const subtitle = children[2] as HTMLElement;
          if (subtitle) {
            const subOpacity =
              progress < 0.12
                ? (progress - 0.06) / 0.06
                : progress > 0.9
                ? 1 - (progress - 0.9) / 0.1
                : 1;
            subtitle.style.opacity = String(Math.max(0, subOpacity));
            subtitle.style.transform = `translateY(${(1 - Math.min(1, Math.max(0, progress - 0.06) / 0.08)) * 15}px)`;
          }
        }

        // Fade out scroll hint
        if (hintRef.current) {
          hintRef.current.style.opacity = String(Math.max(0, 1 - progress * 4));
        }
      },
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(animFrameId);
      st.kill();
      window.removeEventListener("resize", resizeCanvas);
      for (const image of cache.values()) if ('close' in image) image.close();
      cache.clear();
    };
  }, [isReady]);

  return (
    <section ref={containerRef} className="relative w-full h-[220vh] bg-[#030303]">
      {/* Sticky Fullscreen Frame Display */}
      <div ref={stickyRef} className="sticky top-0 h-svh w-full overflow-hidden bg-[#030303]">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="w-full h-full object-cover"
          style={{
            opacity: isReady ? 1 : 0.4,
            transition: "opacity 0.7s ease-out",
          }}
        />

        {/* Cinematic gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#030303] via-transparent to-[#030303]/70 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#030303]/30 via-transparent to-[#030303]/30 pointer-events-none" />

        {/* Gold progress bar at top */}
        <div className="absolute top-0 left-0 right-0 h-[2px] z-30 bg-[#D4AF37]/10">
          <div
            ref={progressBarRef}
            className="h-full origin-left"
            style={{
              background: "linear-gradient(90deg, #D4AF37 0%, #FFF6D6 50%, #D4AF37 100%)",
              transform: "scaleX(0)",
              transition: "none",
              boxShadow: "0 0 12px rgba(212, 175, 55, 0.6)",
            }}
          />
        </div>

        {/* Floating Overlay Text */}
        <div
          ref={overlayRef}
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center z-10"
        >
          <div
            className="inline-flex items-center gap-2 px-5 py-1.5 luxury-glass border-[#D4AF37]/30 mb-6"
            style={{ opacity: 0 }}
          >
            <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping" />
            <span className="text-[10px] uppercase tracking-[0.4em] text-[#FFF6D6] font-semibold">
              Cinématique Haute Joaillerie
            </span>
          </div>

          <h2
            className="font-serif text-4xl sm:text-7xl text-[#FDFBF7] font-light max-w-4xl leading-[1.1] mb-4"
            style={{ opacity: 0 }}
          >
            L'Alliance de la <br />
            <span className="gold-gradient-text italic font-serif">Pureté &amp; du Geste</span>
          </h2>

          <p
            className="text-xs sm:text-sm text-[#FDFBF7]/70 font-light tracking-widest uppercase"
            style={{ opacity: 0 }}
          >
            Savoir-faire éco-responsable &amp; orfèvrerie marocaine
          </p>
        </div>

        {/* Scroll hint */}
        <div
          ref={hintRef}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 transition-opacity pointer-events-none"
        >
          <span className="text-[9px] uppercase tracking-[0.3em] text-[#D4AF37]/80 font-light">
            Défiler pour explorer
          </span>
          <div className="w-[1px] h-6 bg-gradient-to-b from-[#D4AF37] to-transparent animate-bounce" />
        </div>

        {/* Loading indicator */}
        {shouldLoad && loadedCount < frameCount && (
          <div role="status" className="absolute bottom-10 right-10 luxury-glass px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-[#D4AF37] animate-pulse">
            Chargement Cinématique ({Math.round((loadedCount / frameCount) * 100)}%)
          </div>
        )}

        {/* Subtle gold halo */}
        <div
          className="absolute top-0 left-0 w-full h-full pointer-events-none z-[5]"
          style={{
            background: "radial-gradient(ellipse at 50% 50%, rgba(212,175,55,0.03) 0%, transparent 70%)",
          }}
        />
      </div>
    </section>
  );
}
