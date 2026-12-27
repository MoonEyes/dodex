import { useCallback, useEffect, useRef, useState } from 'react';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';

export type SmartClipboardMatch =
  | { kind: 'coord'; x: number; y: number; raw: string }
  | { kind: 'quest'; questId: number; name: string; roadmapId?: string; raw: string }
  | { kind: 'boss'; bossId: string; name: string; dungeonName: string; level: number; raw: string }
  | { kind: 'build'; code: string; raw: string };

const ALL_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];
const QUEST_INDEX = ALL_GUIDES.flatMap((g) =>
  g.phases.flatMap((p) =>
    p.quests.map((q) => ({
      questId: q.dofusdbId,
      name: q.name,
      norm: normalize(q.name),
      roadmapId: g.id,
    }))
  )
);
const BOSS_INDEX = DUNGEON_BOSSES.map((b) => ({
  bossId: b.id,
  name: b.name,
  dungeonName: b.dungeonName,
  level: b.level,
  normName: normalize(b.name),
  normDungeon: normalize(b.dungeonName),
}));

let lastSelfCopied = '';

export function markClipboardSelfWrite(text: string): void {
  lastSelfCopied = text.trim();
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mots entiers seulement : « moonlight » n'est pas le boss Moon. */
const hasWords = (text: string, words: string) => ` ${text} `.includes(` ${words} `);

export function parseSmartClipboard(rawText: string): SmartClipboardMatch | null {
  const raw = rawText.trim();
  if (!raw || raw.length < 3 || raw.length > 320) return null;

  // 1. Code build DODEX2
  if (raw.startsWith('DODEX2:')) {
    return { kind: 'build', code: raw, raw };
  }

  // 2. Coordonnée Dofus : [5,-18], [-25, -36], /travel -25 -36 ou "-25,-36"
  const coordMatch =
    raw.match(/\/travel\s+(-?\d{1,3})[,\s]+(-?\d{1,3})/i) ||
    raw.match(/\[\s*(-?\d{1,3})\s*[,; ]\s*(-?\d{1,3})\s*\]/) ||
    raw.match(/^\s*(-?\d{1,3})\s*,\s*(-?\d{1,3})\s*$/);
  if (coordMatch) {
    const x = Number(coordMatch[1]);
    const y = Number(coordMatch[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && x >= -100 && x <= 100 && y >= -100 && y <= 100) {
      return { kind: 'coord', x, y, raw };
    }
  }

  const norm = normalize(raw);
  if (norm.length < 4 || norm.length > 80) return null;

  // 3. Boss ou Donjon connu
  const boss = BOSS_INDEX.find(
    (b) => b.normName === norm || b.normDungeon === norm || (norm.length >= 6 && (hasWords(b.normName, norm) || hasWords(norm, b.normName)))
  );
  if (boss) {
    return { kind: 'boss', bossId: boss.bossId, name: boss.name, dungeonName: boss.dungeonName, level: boss.level, raw };
  }

  // 4. Quête connue (exacte ou correspondance forte >= 7 caractères)
  const quest = QUEST_INDEX.find(
    (q) => q.norm === norm || (norm.length >= 7 && (hasWords(q.norm, norm) || hasWords(norm, q.norm)))
  );
  if (quest) {
    return { kind: 'quest', questId: quest.questId, name: quest.name, roadmapId: quest.roadmapId, raw };
  }

  return null;
}

/**
 * Détecteur intelligent de presse-papier (Electron IPC + navigateur au focus/paste).
 * Reconnaît coordonnées [x,y], /travel, noms de quêtes, boss et codes stuff DODEX2
 * sans jamais réagir aux textes copiés par DODEX lui-même.
 */
export function useSmartClipboard() {
  const [match, setMatch] = useState<SmartClipboardMatch | null>(null);
  const lastSeenRef = useRef<string>('');
  const timerRef = useRef<number>(0);

  const dismiss = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setMatch(null);
  }, []);

  const inspectText = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || clean === lastSeenRef.current || clean === lastSelfCopied) return;
    lastSeenRef.current = clean;

    const found = parseSmartClipboard(clean);
    if (!found) return;
    setMatch(found);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setMatch(null), 9000);
  }, []);

  const checkClipboard = useCallback(async () => {
    if (document.hidden) return;
    try {
      let text = '';
      if (window.krosmoAPI?.readClipboardText) {
        text = await window.krosmoAPI.readClipboardText();
      } else if (document.hasFocus() && navigator.clipboard?.readText) {
        text = await navigator.clipboard.readText();
      }
      if (text) inspectText(text);
    } catch {
      // Permission presse-papier non accordée en navigateur : ignoré silencieusement
    }
  }, [inspectText]);

  useEffect(() => {
    // Capture initiale silencieuse pour ne pas pop au lancement avec un ancien presse-papier
    (async () => {
      try {
        const initial = window.krosmoAPI?.readClipboardText
          ? await window.krosmoAPI.readClipboardText()
          : '';
        if (initial) lastSeenRef.current = initial.trim();
      } catch {
        // ignore
      }
    })();

    const onFocus = () => {
      void checkClipboard();
    };
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const text = e.clipboardData?.getData('text/plain');
      if (text) inspectText(text);
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('paste', onPaste);

    // En Electron, écoute légère (1.8s) uniquement quand la fenêtre est visible
    let intervalId = 0;
    if (window.krosmoAPI?.readClipboardText) {
      intervalId = window.setInterval(() => {
        if (!document.hidden) void checkClipboard();
      }, 1800);
    }

    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('paste', onPaste);
      window.clearInterval(intervalId);
      window.clearTimeout(timerRef.current);
    };
  }, [checkClipboard, inspectText]);

  return { match, dismiss };
}
