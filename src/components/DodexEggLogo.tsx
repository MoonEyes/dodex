import React from 'react';

interface DodexEggLogoProps {
  size?: number;
  className?: string;
}

/**
 * DODEX Brand Emblem v2 — Luxury Faceted Obsidian-Crystal Dofus Crest
 * Sharp geometric crystal facets, slowly orbiting arcane filigree ring, pulsing dragon core & crisp specular light.
 */
export const DodexEggLogo: React.FC<DodexEggLogoProps> = ({ size = 32, className = '' }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`dodex-crest-svg ${className}`}
      style={{ flexShrink: 0, display: 'block' }}
      aria-label="DODEX"
    >
      <defs>
        {/* Deep obsidian-amethyst crystal base */}
        <linearGradient id={`${uid}-shell`} x1="16" y1="8" x2="50" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E9D5FF" />
          <stop offset="22%" stopColor="#A855F7" />
          <stop offset="62%" stopColor="#4C1D95" />
          <stop offset="100%" stopColor="#0D0816" />
        </linearGradient>

        {/* Left bright crystal facet */}
        <linearGradient id={`${uid}-facet-l`} x1="16" y1="12" x2="34" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5D0FE" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#C084FC" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#3B0764" stopOpacity="0.1" />
        </linearGradient>

        {/* Right deep orchid facet */}
        <linearGradient id={`${uid}-facet-r`} x1="48" y1="16" x2="30" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EC4899" stopOpacity="0.72" />
          <stop offset="65%" stopColor="#6B21A8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#090512" stopOpacity="0.85" />
        </linearGradient>

        {/* Metallic platinum-violet ring */}
        <linearGradient id={`${uid}-ring`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F3FF" />
          <stop offset="45%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>

        {/* Glowing dragon heart core */}
        <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="42%" stopColor="#F0ABFC" />
          <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
        </radialGradient>

        {/* Ambient halo */}
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.42" />
          <stop offset="62%" stopColor="#EC4899" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <clipPath id={`${uid}-clip`}>
          <path d="M32 7 L47 22 L49 41 L32 57 L15 41 L17 22 Z" />
        </clipPath>
      </defs>

      {/* Soft ambient core glow */}
      <circle cx="32" cy="32" r="28" fill={`url(#${uid}-aura)`} className="dodex-egg-aura" />

      {/* Rotating geometric arcane orbital ring */}
      <g className="dodex-crest-orbit">
        <circle
          cx="32"
          cy="32"
          r="27"
          stroke={`url(#${uid}-ring)`}
          strokeWidth="1.2"
          strokeOpacity="0.58"
          strokeDasharray="16 8 4 8"
          strokeLinecap="round"
        />
        <circle cx="32" cy="5" r="2.1" fill="#F5F3FF" />
        <circle cx="32" cy="59" r="1.7" fill="#EC4899" />
      </g>

      {/* Subtle counter-rotating diamond frame */}
      <path
        d="M32 3.5 L60.5 32 L32 60.5 L3.5 32 Z"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="0.9"
        fill="none"
      />

      {/* Main Faceted Crystal Dofus Silhouette */}
      <path
        d="M32 7 L47 22 L49 41 L32 57 L15 41 L17 22 Z"
        fill={`url(#${uid}-shell)`}
        stroke={`url(#${uid}-ring)`}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Architectural Crystal Facets inside the Egg */}
      <g clipPath={`url(#${uid}-clip)`}>
        <polygon points="32,7 17,22 32,33" fill={`url(#${uid}-facet-l)`} />
        <polygon points="32,7 47,22 32,33" fill="rgba(255,255,255,0.22)" />
        <polygon points="17,22 15,41 32,33" fill="rgba(192,132,252,0.22)" />
        <polygon points="47,22 49,41 32,33" fill={`url(#${uid}-facet-r)`} />
        <polygon points="15,41 32,57 32,33" fill="rgba(15,8,28,0.58)" />
        <polygon points="49,41 32,57 32,33" fill="rgba(9,5,18,0.78)" />

        {/* Crisp inner facet lines */}
        <path
          d="M32 7 V57 M17 22 L32 33 L47 22 M15 41 L32 33 L49 41"
          stroke="rgba(255,255,255,0.24)"
          strokeWidth="0.75"
        />

        {/* Animated subtle diagonal glass sheen */}
        <rect
          x="-16"
          y="4"
          width="14"
          height="58"
          fill="rgba(255,255,255,0.28)"
          className="dodex-egg-sheen"
        />
      </g>

      {/* Pulsing Dragon Core Diamond */}
      <circle cx="32" cy="33" r="8.5" fill={`url(#${uid}-core)`} className="dodex-egg-core" />
      <path
        d="M32 27.5 L36 33 L32 38.5 L28 33 Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
        className="dodex-egg-core"
      />
    </svg>
  );
};
