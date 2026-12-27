/**
 * Synthétiseur Web Audio API ultra-léger pour DODEX (0 fichier audio, 0 requête réseau).
 * Micro-sons cristallins feutrés façon launcher AAA, activables/coupables en 1 clic dans la barre de titre.
 */

const STORAGE_KEY = 'dodex_sfx_enabled';

let audioCtx: AudioContext | null = null;

export function isSfxEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSfxEnabled(enabled: boolean): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent<boolean>('dodex:sfx-changed', { detail: enabled }));
  return enabled;
}

export function toggleSfx(): boolean {
  const next = !isSfxEnabled();
  setSfxEnabled(next);
  if (next) playUiClick();
  return next;
}

function getCtx(): AudioContext | null {
  if (!isSfxEnabled() || typeof window === 'undefined') return null;
  if (document.documentElement.classList.contains('ec-lite')) return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Petit clic verre/métal feutré sur les boutons principaux. */
export function playUiClick(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1180, now);
  osc.frequency.exponentialRampToValueAtTime(640, now + 0.048);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.065);
}

/** Léger éclat magnétique quand tu cliques une coordonnée /travel. */
export function playTravelWhoosh(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(1040, now + 0.13);

  overtone.type = 'triangle';
  overtone.frequency.setValueAtTime(780, now);
  overtone.frequency.exponentialRampToValueAtTime(1560, now + 0.13);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.036, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

  osc.connect(gain);
  overtone.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + 0.17);
  overtone.stop(now + 0.17);
}

/** Carillon cristallin doux (quinte montante E5 → B5) à la validation d'une étape. */
export function playStepValidate(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [659.25, 987.77];

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.055;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.048, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.26);
  });
}

/** Arpège doré luxueux (3 notes) lors d'un Dofus, badge ou nouveau rang débloqué. */
export function playRewardFanfare(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [523.25, 783.99, 1174.66];

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 2 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(idx === 2 ? 0.052 : 0.042, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.45);
  });
}
