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

/** Ctrl+Tab (cycle des onglets), Ctrl+K (palette), Alt+0..9 (onglets), Alt+B / Alt+S / Alt+F. */
export function useShellShortcuts({
  desk,
  activeTab,
  setActiveTab,
  paletteOpen,
  setPaletteOpen,
  navigateTo,
  setSidebarCollapsed,
  setSplitOpen,
  setFocusMode,
}: ShellShortcutsArgs) {
  useEffect(()=>{
    function cycle(e:KeyboardEvent){
      if(e.defaultPrevented || e.isComposing || e.keyCode===229)return;
      if(!e.ctrlKey || e.key!=='Tab' || paletteOpen || document.querySelector('dialog[open]'))return;
      e.preventDefault();
      const docked=desk.tabs.filter(t=>!desk.panes.some(w=>w.entry.id==='page-'+t));
      const n=docked.length;
      if(n)setActiveTab(docked[(docked.indexOf(activeTab)+(e.shiftKey?-1:1)+n)%n]);
    }
    window.addEventListener('keydown',cycle);
    return ()=>window.removeEventListener('keydown',cycle);
  },[desk.tabs,desk.panes,activeTab,paletteOpen]);

  // Global keyboard shortcuts: Ctrl+K Command Palette, Alt+1..8 Tabs, Alt+B Sidebar, Alt+S Split-View
  useEffect(() => {
    const tabByKey: Record<string, AnyNavTarget> = {
      '0': 'progress',
      '9': 'atlas',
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
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        desk.show('Recherche'); setPaletteOpen((v) => !v);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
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
  }, [navigateTo]);
}
