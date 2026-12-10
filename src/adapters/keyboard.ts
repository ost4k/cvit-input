import type { InputAdapter, InputSource } from '../core/types.js';

const editable = 'input, textarea, select, [role="textbox"], [role="combobox"], [role="spinbutton"]';
const nativeActivation = 'a[href], button, summary, label, audio[controls], video[controls], [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="option"], [role="tab"], [role="radio"]';
const nativeArrows = '[role="slider"], [role="listbox"], [role="grid"], [role="tree"], [role="menu"], [role="menubar"], [role="radiogroup"], [role="tablist"], [role="toolbar"], [role="treegrid"]';

export interface KeyboardOptions {
  readonly root?: Document | HTMLElement;
  /** Recognize keys exposed by a compatible remote. Ordinary keys default to keyboard. */
  readonly isRemote?: (event: KeyboardEvent) => boolean;
}

export function createKeyboardAdapter({ root, isRemote }: KeyboardOptions = {}): InputAdapter {
  return { start(host) {
    const target = root ?? globalThis.document;
    if (!target) return () => {};
    const doc = target.nodeType === 9 ? target as Document : target.ownerDocument!;
    const win = doc.defaultView;
    const keyboard = { kind: 'keyboard' } as const;
    const remote = { kind: 'remote' } as const;
    const held = new Map<string, { source: InputSource; control: string }>();
    let composing = false;

    function protectedEvent(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || composing || event.key === 'Process' ||
          event.key === 'Dead' || event.key === 'Tab' || event.ctrlKey || event.altKey || event.metaKey ||
          event.shiftKey || doc.designMode === 'on') return true;
      return event.composedPath().some(node => {
        if (!win || !(node instanceof win.Element)) return false;
        return (node as HTMLElement).isContentEditable || node.matches(editable) ||
          ((event.key === 'Enter' || event.key === ' ') && node.matches(nativeActivation)) ||
          (event.key.startsWith('Arrow') && node.matches(nativeArrows)) ||
          (event.key === 'Escape' && node.matches('dialog[open]'));
      });
    }

    function onKeyDown(raw: Event) {
      const event = raw as KeyboardEvent;
      const source = isRemote?.(event) ? remote : keyboard;
      if (event.isTrusted && !event.repeat && !event.isComposing) host.reportSource(source);
      if (protectedEvent(event) || doc.hidden) return;
      const key = event.code || event.key;
      const control = `key:${event.key}`;
      if (event.repeat && !held.has(key)) return;
      if (!event.repeat && !held.has(key)) held.set(key, { source, control });
      const saved = held.get(key)!;
      if (host.emit({ ...saved, phase: event.repeat ? 'repeat' : 'press', time: event.timeStamp })) event.preventDefault();
    }

    function onKeyUp(raw: Event) {
      const event = raw as KeyboardEvent;
      const key = event.code || event.key;
      const saved = held.get(key);
      if (!saved) return;
      held.delete(key);
      if (protectedEvent(event)) {
        // The target may have opened an editor on keydown. Retire the old press silently.
        host.cancelControl(saved.source, saved.control);
      } else if (host.emit({ ...saved, phase: 'release', time: event.timeStamp })) event.preventDefault();
    }

    function reset() {
      held.clear();
      composing = false;
      host.forgetSource(keyboard);
      host.forgetSource(remote);
    }

    const listeners = new AbortController();
    const { signal } = listeners;
    target.addEventListener('keydown', onKeyDown, { signal });
    // The release can occur after focus has moved out of the adapter's root.
    doc.addEventListener('keyup', onKeyUp, { signal });
    doc.addEventListener('compositionstart', () => { reset(); composing = true; }, { signal });
    doc.addEventListener('compositionend', () => { composing = false; }, { signal });
    doc.addEventListener('visibilitychange', reset, { signal });
    win?.addEventListener('blur', reset, { signal });
    win?.addEventListener('pagehide', reset, { signal });
    return () => { listeners.abort(); reset(); };
  } };
}
