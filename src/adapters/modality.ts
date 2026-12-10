import type { InputAdapter } from '../core/types.js';

export function createPointerAdapter(root?: Document | HTMLElement): InputAdapter {
  return { start(host) {
    const target = root ?? globalThis.document;
    if (!target) return () => {};
    const listeners = new AbortController();
    target.addEventListener('pointerdown', (raw: Event) => {
      const event = raw as PointerEvent;
      host.reportSource({ kind: event.pointerType === 'touch' ? 'touch' : 'pointer' });
    }, { passive: true, signal: listeners.signal });
    return () => listeners.abort();
  } };
}
