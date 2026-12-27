/** Resolve previously saved DofusDB URLs and live items when the image host is unavailable. */
export function installImageFallback() {
  const recover = (event: Event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    const source = img.currentSrc || img.src;
    const icon = source.match(/^https:\/\/api\.dofusdb\.fr\/img\/((?:items|monsters|breeds)\/[\w-]+\.png)(?:\?.*)?$/i);
    const stat = source.match(/^https:\/\/dofusdb\.fr\/icons\/(characteristics\/[\w-]+\.png)$/i);
    const backup = img.dataset.iconBackup;
    const candidates = [
      backup?.startsWith('./media/icons/') && backup,
      (icon || stat) && './media/icons/' + (icon || stat)?.[1],
      './dodex-icon.png',
    ];
    // Each failed local file falls through to the app emblem, never back to itself.
    const emblem = new URL('./dodex-icon.png', document.baseURI).href;
    if (source === emblem) return;
    const next = candidates.find(path => path && new URL(path, document.baseURI).href !== source);
    if (!next) return;
    event.stopPropagation();
    img.removeAttribute('srcset');
    img.src = next;
  };
  window.addEventListener('error', recover, true);
  if (import.meta.hot) import.meta.hot.dispose(() => window.removeEventListener('error', recover, true));
}
