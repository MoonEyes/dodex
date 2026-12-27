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
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  return false;
}

interface CinematicBackdropProps {
  /** Clé du visuel/vidéo dans `public/media/cinematics/` */
  scene: string;
  /** Image haute définition intégrée (toujours affichée immédiatement avec drift cinématique) */
  fallbackImage?: CinematicSceneId;
  className?: string;
  blendMode?: 'screen' | 'normal';
}

/**
 * Arrière-plan cinématique Éclipse Dorée :
 * - affiche immédiatement l'artwork sur-mesure avec mouvement lent GPU (Ken Burns)
 * - passe automatiquement sur une boucle vidéo Higgsfield `.webm`/`.mp4` du même nom si présente
 * - se met en pause automatiquement hors écran, fenêtre masquée ou en Mode FX lite (0% GPU en jeu)
 */
export const CinematicBackdrop: React.FC<CinematicBackdropProps> = ({
  scene,
  fallbackImage,
  className = '',
  blendMode = 'normal',
}) => {
  const [sourceIndex, setSourceIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [videoExhausted, setVideoExhausted] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const sources = getCinematicVideoUrls(scene);
  const activeSrc = sources[sourceIndex];
  const imgUrl = fallbackImage ? getCinematicImageUrl(fallbackImage) : null;

  useEffect(() => {
    setSourceIndex(0);
    setVideoReady(false);
    setVideoExhausted(false);
  }, [scene]);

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
    <div className={`cinema-stage ${className}`} aria-hidden="true">
      {imgUrl && !videoReady && (
        <img
          src={imgUrl}
          alt=""
          className="cinema-still-img"
          loading="eager"
          decoding="async"
        />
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
    </div>
  );
};

const SPLASH_SESSION_KEY = 'dodex_splash_seen_v213';

/**
 * Écran d'intro cinématique au lancement mettant en scène le Dofus d'obsidienne Éclipse Dorée
 * (ou une vidéo Higgsfield `splash-dofus.webm` / `.mp4` si ajoutée). Skippable en 1 clic.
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
    const maxTimer = window.setTimeout(dismiss, videoReady ? 3800 : 1850);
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
