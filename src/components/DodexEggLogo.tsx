import React from 'react';

interface DodexEggLogoProps {
  size?: number;
  className?: string;
  /** Force le cadre orbital (par défaut : seulement à partir de 40 px). */
  full?: boolean;
}

const SHELL = 'M32 7 L47 22 L49 41 L32 57 L15 41 L17 22 Z';
const C = 'var(--kg-accent, #5b6cff)';
const S = 'var(--kg-secondary, #3ce3e8)';
const H = 'var(--kg-highlight, #c7d2fe)';
const V = '#3b1a7a'; // violet profond : les facettes dans l'ombre virent au violet, quel que soit le thème
const mix = (a: string, pa: number, b: string) => `color-mix(in srgb, ${a} ${pa}%, ${b})`;

/**
 * Emblème DODEX : cristal à six facettes éclairé d'en haut à gauche, cœur lumineux.
 * Les couleurs suivent le thème. En petite taille on ne garde que le cristal ; le losange et l'anneau
 * orbital n'apparaissent qu'en grand.
 */
export const DodexEggLogo: React.FC<DodexEggLogoProps> = ({ size = 32, className = '', full }) => {
  const uid = React.useId().replace(/:/g, '');
  const big = full ?? size >= 40;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`dodex-crest-svg dgx2 ${big ? 'dgx2-full' : ''} ${className}`}
      style={{ flexShrink: 0, display: 'block', overflow: 'visible' }}
      role="img"
      aria-label="DODEX"
    >
      <defs>
        <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.4" style={{ stopColor: S }} />
          <stop offset="1" style={{ stopColor: S, stopOpacity: 0 }} />
        </radialGradient>
        <linearGradient id={`${uid}-edge`} x1="15" y1="7" x2="49" y2="57" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: H }} />
          <stop offset="0.5" style={{ stopColor: S }} />
          <stop offset="1" style={{ stopColor: C }} />
        </linearGradient>
        <clipPath id={`${uid}-clip`}>
          <path d={SHELL} />
        </clipPath>
      </defs>

      {big && (
        <>
          <path d="M32 3 L61 32 L32 61 L3 32 Z" stroke="#fff" strokeOpacity="0.12" strokeWidth="0.8" />
          <g className="dgx2-orbit">
            <circle cx="32" cy="32" r="28" stroke={`url(#${uid}-edge)`} strokeOpacity="0.55" strokeWidth="1" strokeDasharray="14 7 3 7" strokeLinecap="round" />
            <circle cx="32" cy="4" r="1.8" style={{ fill: H }} />
            <circle cx="32" cy="60" r="1.4" style={{ fill: S }} />
          </g>
        </>
      )}

      {/* Six facettes, lumière en haut à gauche */}
      <g clipPath={`url(#${uid}-clip)`}>
        <polygon points="32,7 17,22 32,33" style={{ fill: mix(H, 88, C) }} />
        <polygon points="32,7 47,22 32,33" style={{ fill: mix(S, 70, H) }} />
        <polygon points="17,22 15,41 32,33" style={{ fill: mix(C, 85, H) }} />
        <polygon points="47,22 49,41 32,33" style={{ fill: mix(C, 62, V) }} />
        <polygon points="15,41 32,57 32,33" style={{ fill: mix(C, 45, V) }} />
        <polygon points="49,41 32,57 32,33" style={{ fill: mix(C, 20, V) }} />
        {/* Reflet franc sur la facette éclairée */}
        <polygon points="32,10 21,22 28,22" fill="#fff" fillOpacity="0.55" />
        <path d="M32 7 V57 M17 22 L32 33 L47 22 M15 41 L32 33 L49 41" stroke="#fff" strokeOpacity="0.3" strokeWidth="0.6" />
        <rect x="-14" y="0" width="9" height="64" fill="#fff" fillOpacity="0.5" className="dgx2-glint" />
      </g>
      <path d={SHELL} stroke={`url(#${uid}-edge)`} strokeWidth="1.4" strokeLinejoin="round" />

      {/* Cœur lumineux */}
      <circle cx="32" cy="33" r="9" fill={`url(#${uid}-core)`} className="dgx2-core" />
      <path d="M32 28 L35.5 33 L32 38 L28.5 33 Z" fill="#fff" fillOpacity="0.95" />
    </svg>
  );
};
