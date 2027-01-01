import { useEffect } from 'react';
import { attachLavaGauge, type LavaGauge } from '../lib/lavaGauge';

const TRACK = '.dofus-progress-track';
const FILL = '.dofus-progress-fill';
const MARKER = 'data-lava';
const MAX_GAUGES = 10; // limite de contextes WebGL du navigateur

/**
 * Remplace le rendu des jauges (.dofus-progress-track) par la lave WebGL.
 * Désactivé en mode allégé (ec-lite) et si l'utilisateur réduit les animations :
 * on garde alors la jauge CSS d'origine.
 */
export function useLavaGauges() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const owned = new Map<HTMLElement, { gauge: LavaGauge | null; fill: HTMLElement }>();
    const retryFailed = new Set<HTMLElement>();
    let scheduled = 0;

    const enabled = () => !root.classList.contains('ec-lite') && !reduced.matches;

    const fillOf = (el: HTMLElement) => el.matches(TRACK) ? el.querySelector<HTMLElement>(FILL) : null;

    const release = (el: HTMLElement, entry: { gauge: LavaGauge | null; fill: HTMLElement }) => {
      entry.gauge?.destroy();
      owned.delete(el);
      // Ne pas effacer un marqueur remplacé par un autre propriétaire.
      if (el.getAttribute(MARKER) === '1') el.removeAttribute(MARKER);
    };

    const clear = () => {
      owned.forEach((entry, el) => release(el, entry));
      retryFailed.clear();
    };

    const scan = () => {
      scheduled = 0;
      if (!enabled()) {
        clear();
        return;
      }
      // Les poignées live sont réconciliées sur la paire effective finale :
      // un passage transitoire hors du DOM ne détruit pas une attache encore valide.
      owned.forEach((entry, el) => {
        if (!el.isConnected || fillOf(el) !== entry.fill || el.getAttribute(MARKER) !== '1'
          || (entry.gauge === null && retryFailed.has(el))) {
          release(el, entry);
        }
      });
      retryFailed.clear();
      let count = Array.from(owned.values()).filter((entry) => entry.gauge !== null).length;
      document.querySelectorAll<HTMLElement>(`${TRACK}:not([${MARKER}])`).forEach((el) => {
        const fill = fillOf(el);
        if (count >= MAX_GAUGES || !fill) return;
        const gauge = attachLavaGauge(el);
        owned.set(el, { gauge, fill });
        el.setAttribute(MARKER, '1');
        if (gauge) count += 1;
      });
    };

    const schedule = () => {
      if (!scheduled) scheduled = requestAnimationFrame(scan);
    };

    const hasClass = (value: string | null, name: string) => value?.split(/\s+/).includes(name) ?? false;
    const relevant = (record: MutationRecord) => {
      if (record.type === 'childList') return true;
      if (!enabled() || !(record.target instanceof Element)) return false;
      const el = record.target as HTMLElement;
      if (record.attributeName === MARKER) {
        // Own writes set the marker to 1 after registering the node. External
        // removal/replacement is meaningful, as is freeing a foreign marker.
        return owned.has(el)
          ? el.getAttribute(MARKER) !== '1'
          : el.matches(TRACK) && !el.hasAttribute(MARKER) && !!el.querySelector(FILL);
      }
      if (record.attributeName !== 'class') return false;
      const trackChanged = hasClass(record.oldValue, 'dofus-progress-track') !== el.classList.contains('dofus-progress-track');
      if (trackChanged) return true;
      const fillChanged = hasClass(record.oldValue, 'dofus-progress-fill') !== el.classList.contains('dofus-progress-fill');
      return fillChanged && (!!el.closest(TRACK) || Array.from(owned.values()).some((entry) => entry.fill === el));
    };
    const mo = new MutationObserver((records) => {
      // Un échec n'a aucune poignée à préserver : un retrait/réinsert peut
      // autoriser une nouvelle tentative même si la paire est déjà reconnectée.
      for (const record of records) {
        if (record.type !== 'childList') continue;
        for (const node of record.removedNodes) {
          owned.forEach((entry, el) => {
            if (entry.gauge === null && (node.contains(el) || node.contains(entry.fill))) {
              retryFailed.add(el);
            }
          });
        }
      }
      if (records.some(relevant)) schedule();
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', MARKER] });
    const mc = new MutationObserver(schedule);
    mc.observe(root, { attributes: true, attributeFilter: ['class'] });
    reduced.addEventListener('change', schedule);
    schedule();

    return () => {
      mo.disconnect();
      mc.disconnect();
      reduced.removeEventListener('change', schedule);
      if (scheduled) cancelAnimationFrame(scheduled);
      clear();
    };
  }, []);
}
