import { useId } from 'react';

// Sculpted Crystalline Diamond Spine Indicator for Active Sidebar Navigation
export function NavRailCrest() {
  const gradient = useId();
  return (
  <svg
    className="nav-rail-crest"
    viewBox="0 0 12 40"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="var(--kg-accent)" stopOpacity="0" />
        <stop offset="20%" stopColor="var(--kg-accent)" stopOpacity="0.9" />
        <stop offset="50%" stopColor="var(--kg-highlight, #ffffff)" stopOpacity="1" />
        <stop offset="80%" stopColor="var(--kg-secondary)" stopOpacity="0.9" />
        <stop offset="100%" stopColor="var(--kg-secondary)" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d="M6 0 7.4 10 6 15 4.6 10Z M6 40 7.4 30 6 25 4.6 30Z"
      fill={`url(#${gradient})`} />
    <path d="M1 13 6 8 11 13 M1 27 6 32 11 27" stroke="var(--kg-accent)" opacity=".65" />
    <g className="nav-rail-crest-core">
      <path d="M6 11 11.5 20 6 29 .5 20Z" fill="var(--kg-bg-panel)" stroke="var(--kg-accent)" />
      <path d="M6 14 10 20 6 26 2 20Z" fill="var(--kg-accent)" />
      <path d="M6 14 6 20 2 20Z" fill="white" />
      <path d="M6 20 10 20 6 26Z" fill="var(--kg-secondary)" />
      <path d="M6 18 8 20 6 22 4 20Z" fill="white" />
    </g>
  </svg>
);
}
