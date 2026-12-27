import React, { useEffect, useRef, useState } from 'react';
import './CinematicMedia.css';
import {
  type CinematicSceneId,
  getCinematicImageUrl,
  getCinematicVideoUrls,
} from '../services/higgsfieldMedia';

function isMotionPaused(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.hidden) return true;
  if (document.documentElement.classList.contains('ec-lite')) return true;
  // Au lancement, la classe n'est pas encore posée : on lit le réglage enregistré.
  if (localStorage.getItem('dodex-lite') === '1') return true;
  if (
    localStorage.getItem('dodex_respect_os_motion') === '1' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  return false;
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  twinkle: number;
  warm: boolean;
  bokeh: boolean;
}

/**
 * Canvas 2D léger (30 fps max) : braises d'or 24K, étincelles champagne et bokeh violet
 * qui montent avec turbulence organique et légère répulsion au passage de la souris.
 */
const EmberCanvas: React.FC<{ count?: number; intensity?: number }> = ({ count = 24, intensity = 1 }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let onScreen = true;
    let rafId = 0;
    let lastDraw = 0;
    const mouse = { x: -999, y: -999 };
    let accentRgb = '236, 196, 106';
    let secondaryRgb = '167, 139, 250';
    let highlightRgb = '255, 244, 212';
    let colorReadAt = -Infinity;

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const readThemeRgb = () => {
      if (!probe) return;
      const style = getComputedStyle(document.documentElement);
      const parse = (prop: string, fb: string) => {
        const val = style.getPropertyValue(prop).trim();
        if (!val) return fb;
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = val;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        return `${r}, ${g}, ${b}`;
      };
      accentRgb = parse('--kg-accent', accentRgb);
      secondaryRgb = parse('--kg-secondary', secondaryRgb);
      highlightRgb = parse('--kg-highlight', highlightRgb);
    };

    const spawn = (randomY: boolean): EmberParticle => {
      const bokeh = Math.random() < 0.22;
      return {
        x: Math.random() * (w || 640),
        y: randomY ? Math.random() * (h || 260) : (h || 260) + 12 + Math.random() * 24,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -(bokeh ? 0.22 + Math.random() * 0.28 : 0.42 + Math.random() * 0.72),
        r: bokeh ? 2.6 + Math.random() * 2.8 : 0.9 + Math.random() * 1.45,
        phase: Math.random() * Math.PI * 2,
        twinkle: 1.8 + Math.random() * 2.8,
        warm: Math.random() < 0.74,
        bokeh,
      };
    };

    let particles: EmberParticle[] = [];
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (particles.length === 0) {
        particles = Array.from({ length: count }, () => spawn(true));
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = Boolean(entry?.isIntersecting);
    });
    observer.observe(canvas);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    resize();

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (now - lastDraw < 32) return; // 30 fps max, fluide et léger
      lastDraw = now;

      if (!onScreen || isMotionPaused()) {
        ctx.clearRect(0, 0, w, h);
        return;
      }

      if (now - colorReadAt > 1500) {
        resize();
        readThemeRgb();
        colorReadAt = now;
      }

      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const sway = Math.sin(t * 1.15 + p.phase) * 0.24;
        p.x += p.vx + sway;
        p.y += p.vy;

        // Douce brise au passage du curseur
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const distSq = dx * dx + dy * dy;
        if (distSq > 1 && distSq < 6400) {
          const push = (1 - Math.sqrt(distSq) / 80) * 0.65;
          p.x += (dx / Math.sqrt(distSq)) * push;
          p.y += (dy / Math.sqrt(distSq)) * push * 0.5;
        }

        if (p.y < -16 || p.x < -20 || p.x > w + 20) {
          particles[i] = spawn(false);
          continue;
        }

        const lifeFade = Math.min(1, p.y / (h * 0.26)) * Math.min(1, (h - p.y + 18) / (h * 0.2));
        const flicker = 0.45 + 0.55 * Math.sin(t * p.twinkle + p.phase);
        const alpha = Math.max(0, Math.min(0.92, lifeFade * flicker * (p.bokeh ? 0.34 : 0.85) * intensity));
        const rgb = p.warm ? accentRgb : secondaryRgb;

        // Halo doux autour de la braise
        const glowR = p.r * (p.bokeh ? 3.8 : 3.2);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
        grad.addColorStop(0, `rgba(${p.warm ? highlightRgb : rgb}, ${alpha})`);
        grad.addColorStop(0.42, `rgba(${rgb}, ${alpha * 0.52})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Petite traînée ascendante pour les étincelles fines
        if (!p.bokeh && alpha > 0.22) {
          ctx.strokeStyle = `rgba(${rgb}, ${alpha * 0.36})`;
          ctx.lineWidth = Math.max(0.7, p.r * 0.6);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - sway * 2.5, p.y - p.vy * 4.2);
          ctx.stroke();
        }
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
    };
  }, [count, intensity]);

  return <canvas ref={canvasRef} className="cinema-ember-canvas" aria-hidden="true" />;
};

interface CinematicBackdropProps {
  /** Clé du visuel/vidéo dans `public/media/cinematics/` */
  scene: string;
  /** Image haute définition intégrée (toujours affichée immédiatement avec parallaxe 3D + faisceaux + braises) */
  fallbackImage?: CinematicSceneId;
  className?: string;
  blendMode?: 'screen' | 'normal';
  embers?: number;
}

/**
 * Scène cinématique vivante Éclipse Dorée :
 * - parallaxe 3D fluide au mouvement de la souris (zéro re-render React)
 * - faisceaux de lumière volumétrique + respiration des runes dorées
 * - braises 24K & bokeh violet générés en direct sur canvas 30fps
 * - bascule automatiquement sur une boucle vidéo Higgsfield `.webm`/`.mp4` du même nom si présente
 */
export const CinematicBackdrop: React.FC<CinematicBackdropProps> = ({
  scene,
  fallbackImage,
  className = '',
  blendMode = 'normal',
  embers = 22,
}) => {
  const [sourceIndex, setSourceIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [videoExhausted, setVideoExhausted] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const sources = getCinematicVideoUrls(scene);
  const activeSrc = sources[sourceIndex];
  const imgUrl = fallbackImage ? getCinematicImageUrl(fallbackImage) : null;

  useEffect(() => {
    setSourceIndex(0);
    setVideoReady(false);
    setVideoExhausted(false);
  }, [scene]);

  // Parallaxe 3D douce pilotée par la souris sur l'artwork
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !imgUrl) return;
    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const tick = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      stage.style.setProperty('--px', `${curX.toFixed(2)}px`);
      stage.style.setProperty('--py', `${curY.toFixed(2)}px`);
      if (Math.abs(targetX - curX) > 0.08 || Math.abs(targetY - curY) > 0.08) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (isMotionPaused()) return;
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetX = -nx * 18;
      targetY = -ny * 11;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [imgUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoReady) return;

    let visible = true;
    const syncPlayback = () => {
      if (!videoRef.current) return;
      if (!visible || isMotionPaused()) videoRef.current.pause();
      else videoRef.current.play().catch(() => {});
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      syncPlayback();
    });
    observer.observe(el);

    document.addEventListener('visibilitychange', syncPlayback);
    window.addEventListener('dodex:lite', syncPlayback);
    syncPlayback();

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      window.removeEventListener('dodex:lite', syncPlayback);
    };
  }, [videoReady, activeSrc]);

  if (!imgUrl && videoExhausted) return null;

  return (
    <div ref={stageRef} className={`cinema-stage ${className}`} aria-hidden="true">
      {imgUrl && !videoReady && (
        <div className="cinema-parallax-wrap">
          <img
            src={imgUrl}
            alt=""
            className="cinema-still-img"
            loading="eager"
            decoding="async"
          />
        </div>
      )}
      {!videoExhausted && activeSrc && (
        <video
          ref={videoRef}
          key={activeSrc}
          src={activeSrc}
          className={`cinema-video-layer ${blendMode === 'screen' ? 'blend-screen' : ''} ${videoReady ? 'ready' : ''}`}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          onCanPlay={() => setVideoReady(true)}
          onError={() => {
            if (sourceIndex + 1 < sources.length) setSourceIndex((i) => i + 1);
            else setVideoExhausted(true);
          }}
        />
      )}
      {imgUrl && (
        <>
          <div className="cinema-rune-pulse" />
          <div className="cinema-light-rays" />
          {embers > 0 && <EmberCanvas count={embers} />}
        </>
      )}
    </div>
  );
};

const SPLASH_SESSION_KEY = 'dodex_splash_seen_v213';

/**
 * Écran d'intro cinématique vivant : Dofus d'obsidienne Éclipse Dorée + anneaux astraux rotatifs + braises live.
 */
export const CinematicSplash: React.FC = () => {
  const [open, setOpen] = useState<boolean>(() => {
    if (isMotionPaused()) return false;
    try {
      if (sessionStorage.getItem(SPLASH_SESSION_KEY) === '1') return false;
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      return true;
    } catch {
      return false;
    }
  });
  const [exiting, setExiting] = useState(false);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [noVideo, setNoVideo] = useState(false);

  const sources = getCinematicVideoUrls('splash-dofus');
  const activeSrc = sources[sourceIndex];

  const dismiss = () => {
    setExiting(true);
    window.setTimeout(() => {
      setOpen(false);
      setExiting(false);
    }, 440);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') dismiss();
    };
    window.addEventListener('keydown', onKey);
    const maxTimer = window.setTimeout(dismiss, videoReady ? 3800 : 2100);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(maxTimer);
    };
  }, [open, videoReady]);

  if (!open) return null;

  return (
    <div
      className={`dodex-splash-overlay ${exiting ? 'exiting' : ''}`}
      onClick={dismiss}
      role="presentation"
    >
      <img
        src={getCinematicImageUrl('splash-dofus')}
        alt=""
        className="dodex-splash-art"
        aria-hidden="true"
      />
      {!noVideo && activeSrc && (
        <video
          key={activeSrc}
          src={activeSrc}
          className={`dodex-splash-video ${videoReady ? 'ready' : ''}`}
          autoPlay
          muted
          playsInline
          onCanPlay={() => setVideoReady(true)}
          onEnded={dismiss}
          onError={() => {
            if (sourceIndex + 1 < sources.length) setSourceIndex((i) => i + 1);
            else setNoVideo(true);
          }}
        />
      )}

      <div className="dodex-splash-orbit outer" aria-hidden="true" />
      <div className="dodex-splash-orbit inner" aria-hidden="true" />
      <div className="dodex-splash-core-glow" aria-hidden="true" />
      <EmberCanvas count={34} intensity={1.2} />
      <div className="dodex-splash-vignette" aria-hidden="true" />

      <div className="dodex-splash-stage">
        <div className="font-brand dodex-splash-title">
          DODE
          <span
            style={{
              background: 'linear-gradient(135deg, var(--kg-accent) 0%, var(--kg-secondary) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            X
          </span>
        </div>
        <div className="dodex-splash-line" />
        <span className="dodex-splash-sub">Compagnon Dofus 3 Unity</span>
      </div>

      <span className="dodex-splash-skip">Cliquer ou Échap pour passer</span>
    </div>
  );
};

/**
 * Flash VFX de victoire joué lorsqu'un Dofus, badge ou rang est débloqué.
 */
export const CinematicBurstOverlay: React.FC = () => {
  const [burst, setBurst] = useState<{ id: number; label?: string } | null>(null);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [noVideo, setNoVideo] = useState(false);

  const sources = getCinematicVideoUrls('quest-burst');
  const activeSrc = sources[sourceIndex];

  useEffect(() => {
    let timer = 0;
    const onBurst = (e: Event) => {
      if (isMotionPaused()) return;
      const detail = (e as CustomEvent<{ label?: string }>).detail;
      setSourceIndex(0);
      setNoVideo(false);
      setBurst({ id: Date.now(), label: detail?.label });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setBurst(null), 1450);
    };
    window.addEventListener('dodex:cinematic-burst', onBurst);
    return () => {
      window.removeEventListener('dodex:cinematic-burst', onBurst);
      window.clearTimeout(timer);
    };
  }, []);

  if (!burst) return null;

  return (
    <div key={burst.id} className="dodex-burst-overlay" aria-hidden="true">
      {!noVideo && activeSrc && (
        <video
          key={`${burst.id}-${activeSrc}`}
          src={activeSrc}
          className="dodex-burst-video"
          autoPlay
          muted
          playsInline
          onError={() => {
            if (sourceIndex + 1 < sources.length) setSourceIndex((i) => i + 1);
            else setNoVideo(true);
          }}
        />
      )}
      <div className="dodex-burst-ring" />
      <div className="dodex-burst-ring secondary" />
      {burst.label && <div className="dodex-burst-label">{burst.label}</div>}
    </div>
  );
};
