import { useEffect } from 'react';
import type { useDesk } from '../components/Desk';
import type { AnyNavTarget, TabId } from '../app/types';

interface ShellShortcutsArgs {
  desk: ReturnType<typeof useDesk>;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  paletteOpen: boolean;
  setPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  navigateTo: (target: AnyNavTarget) => void;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setSplitOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setFocusMode: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Ctrl+K (palette), Alt+←/→ (historique), Alt+0..8 (rubriques), Alt+B / Alt+S / Alt+F. */
export function useShellShortcuts({
  desk,
  paletteOpen,
  setPaletteOpen,
  navigateTo,
  setSidebarCollapsed,
  setSplitOpen,
  setFocusMode,
}: ShellShortcutsArgs) {
  useEffect(() => {
    const tabByKey: Record<string, AnyNavTarget> = {
      '0': 'progress',
      '1': 'hub',
      '2': 'dofus',
      '3': 'dungeons',
      '4': 'stuffs',
      '5': 'quests',
      '6': 'hunt',
      '7': 'ocre',
      '8': 'ai',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        desk.show('Recherche');
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !paletteOpen) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          desk.step(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          desk.step(1);
          return;
        }
        const lower = e.key.toLowerCase();
        if (tabByKey[e.key]) {
          e.preventDefault();
          navigateTo(tabByKey[e.key]);
        } else if (lower === 'b') {
          e.preventDefault();
          setSidebarCollapsed((v) => !v);
        } else if (lower === 's') {
          e.preventDefault();
          setSplitOpen((v) => !v);
        } else if (lower === 'f') {
          e.preventDefault();
          setFocusMode((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigateTo, desk, paletteOpen, setPaletteOpen, setSidebarCollapsed, setSplitOpen, setFocusMode]);
}
