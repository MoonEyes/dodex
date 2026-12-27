import type { AmbientMood } from '../../app/appView';
import { CinematicBackdrop } from '../CinematicMedia';

/** Atmosphère OLED : orbes d'ambiance + poussière animée + grain + VFX vidéo optionnel. */
export function AmbientStage({ ambientMood }: { ambientMood: AmbientMood }) {
  return (
    <>
    <div className="dodex-ambient-stage" aria-hidden="true">
      <CinematicBackdrop scene="ambient-vfx" className="scene-ambient" blendMode="screen" />
      <div
        className="dodex-ambient-orb-primary"
        style={{
          background: `radial-gradient(ellipse at center, ${ambientMood.primary} 0%, transparent 72%)`,
        }}
      />
      <div
        className="dodex-ambient-orb-secondary"
        style={{
          background: `radial-gradient(ellipse at center, ${ambientMood.secondary} 0%, transparent 72%)`,
        }}
      />
      {[
        { left: '9%', top: '78%', size: 2.5, dur: '13s', delay: '0s', blur: 0, tone: 'var(--kg-accent)' },
        { left: '21%', top: '86%', size: 4.5, dur: '19s', delay: '-5s', blur: 1.5, tone: 'var(--kg-secondary)' },
        { left: '34%', top: '74%', size: 2, dur: '15s', delay: '-3s', blur: 0, tone: 'var(--kg-highlight, #fff)' },
        { left: '47%', top: '88%', size: 3, dur: '17s', delay: '-8s', blur: 0.5, tone: 'var(--kg-accent)' },
        { left: '58%', top: '72%', size: 2, dur: '14s', delay: '-7s', blur: 0, tone: 'var(--kg-secondary)' },
        { left: '69%', top: '85%', size: 5, dur: '22s', delay: '-11s', blur: 1.8, tone: 'var(--kg-accent)' },
        { left: '79%', top: '76%', size: 2.5, dur: '15s', delay: '-2s', blur: 0, tone: 'var(--kg-highlight, #fff)' },
        { left: '90%', top: '69%', size: 3, dur: '18s', delay: '-9s', blur: 0.5, tone: 'var(--kg-secondary)' },
        { left: '28%', top: '52%', size: 2, dur: '16s', delay: '-12s', blur: 0, tone: 'var(--kg-accent)' },
        { left: '84%', top: '46%', size: 4, dur: '21s', delay: '-6s', blur: 1.4, tone: 'var(--kg-highlight, #fff)' },
      ].map((p, idx) => (
        <span
          key={idx}
          className="dodex-fx-dust"
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            background: p.tone,
            boxShadow: `0 0 ${p.size * 3.5}px ${p.tone}`,
            filter: p.blur ? `blur(${p.blur}px)` : undefined,
            ['--dur' as string]: p.dur,
            ['--delay' as string]: p.delay,
          }}
        />
      ))}
    </div>
    <div className="dodex-grain-overlay" aria-hidden="true" />
    </>
  );
}
