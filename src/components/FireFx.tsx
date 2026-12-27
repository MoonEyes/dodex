import React, { useEffect, useRef } from 'react';

/**
 * Explosion d'étincelles + onde au clic sur Valider (aux couleurs du thème).
 * À poser dans un conteneur positionné (`.fx-fire-host`). 
 */
export const FireFx: React.FC = () => {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const host = ref.current?.parentElement;
    const el = ref.current;
    if (!host || !el) return undefined;
    let timer = 0;
    const burst = () => {
      el.classList.remove('is-burst');
      void el.offsetWidth;
      el.classList.add('is-burst');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove('is-burst'), 900);
    };
    host.addEventListener('pointerdown', burst);
    return () => {
      host.removeEventListener('pointerdown', burst);
      window.clearTimeout(timer);
    };
  }, []);
  return (
    <span ref={ref} className="fx-fire" aria-hidden="true">
      <u />
      {Array.from({ length: 12 }, (_, i) => (
        <b key={i} style={{ ['--i' as string]: i }} />
      ))}
    </span>
  );
};
