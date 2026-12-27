/** Canal entre la grande fenêtre DODEX et la fenêtre HUD (même origine, deux fenêtres Electron). */
const channel: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dodex-windows') : null;

export type WindowMessage =
  | { type: 'guide-focus'; focus: unknown }
  | { type: 'need-focus' }
  | { type: 'open-guide'; focus: unknown }
  | { type: 'ask-ai'; prompt: string }
  | { type: 'atlas'; detail: { x: number; y: number; label?: string } };

/** Le message part vers les autres fenêtres, jamais vers celle qui l'envoie. */
export function postToOtherWindow(message: WindowMessage) {
  channel?.postMessage(message);
}

export function onWindowMessage(handler: (message: WindowMessage) => void) {
  const listener = (event: MessageEvent<WindowMessage>) => handler(event.data);
  channel?.addEventListener('message', listener);
  return () => channel?.removeEventListener('message', listener);
}
