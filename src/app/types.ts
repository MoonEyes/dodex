export type TabId = 'progress' | 'hub' | 'dofus' | 'dungeons' | 'stuffs' | 'hunt' | 'wanted' | 'fm' | 'ai' | 'profiles' | 'settings';
export type AnyNavTarget = TabId | 'beginner' | 'quests' | 'ocre';

export interface ToastState {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'success' | 'warn' | 'info';
}
