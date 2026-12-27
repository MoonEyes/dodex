export type TabId = 'progress' | 'atlas' | 'hub' | 'dofus' | 'dungeons' | 'stuffs' | 'hunt' | 'ocre' | 'wanted' | 'dreams' | 'ai' | 'profiles' | 'settings';
export type AnyNavTarget = TabId | 'beginner' | 'quests';

export interface ToastState {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'success' | 'warn' | 'info';
}
