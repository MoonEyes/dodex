/**
 * Résolveur léger des visuels & cinématiques OLED de DODEX (`public/media/cinematics/`).
 *
 * Chaque scène possède un artwork Éclipse Dorée haute définition (`.jpg`) animé en GPU,
 * et se met automatiquement à niveau vers une boucle vidéo Higgsfield (`.webm` / `.mp4`)
 * du même nom si elle est présente dans `public/media/cinematics/`.
 */

export type CinematicSceneId =
  | 'splash-dofus'
  | 'hero-eclipse'
  | 'banner-quests'
  | 'banner-dungeons'
  | 'banner-stuffs'
  | 'banner-hunt'
  | 'banner-ocre'
  | 'banner-oracle'
  | 'ambient-vfx'
  | 'quest-burst';

function mediaBase(): string {
  const base = import.meta.env.BASE_URL || './';
  return base.endsWith('/') ? `${base}media/cinematics/` : `${base}/media/cinematics/`;
}

export function getCinematicImageUrl(scene: CinematicSceneId): string {
  return `${mediaBase()}${scene}.jpg`;
}

export function getCinematicVideoUrls(scene: string): string[] {
  const dir = mediaBase();
  return [`${dir}${scene}.webm`, `${dir}${scene}.mp4`];
}

export function triggerCinematicBurst(label?: string): void {
  window.dispatchEvent(new CustomEvent<{ label?: string }>('dodex:cinematic-burst', { detail: { label } }));
}
