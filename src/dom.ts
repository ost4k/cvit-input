import { createIntentBus, isFocusable } from '@standarx/nav';
import { spatialPlugin } from '@standarx/nav/spatial';
import type { ActionEvent, Direction } from './core/types.js';

export interface DomNavigationOptions {
  readonly root: HTMLElement;
  readonly scrollStep?: number;
}

interface Scope {
  root: HTMLElement;
  modal?: HTMLDialogElement;
  previous?: HTMLElement;
  unsubscribe?: () => void;
}

const activatable = 'button, a[href], summary, input:is([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"]), [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"]';

export function createDomNavigation({ root, scrollStep = 56 }: DomNavigationOptions) {
  if (!Number.isFinite(scrollStep) || scrollStep <= 0) throw new RangeError('Invalid DOM scroll step');
  const doc = root.ownerDocument;
  const scopes: Scope[] = [];
  let disposed = false;
  let engine: ReturnType<typeof spatialPlugin> | undefined;
  let destroy: (() => void) | undefined;

  function activeElement(): HTMLElement | undefined {
    let node = doc.activeElement;
    while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
    return node instanceof doc.defaultView!.HTMLElement ? node : undefined;
  }

  function contains(parent: HTMLElement, element: HTMLElement): boolean {
    // The host defines scope ownership for controls inside open shadow roots.
    let node = element;
    for (;;) {
      if (parent.contains(node)) return true;
      const host = (node.getRootNode() as ShadowRoot).host;
      if (!(host instanceof doc.defaultView!.HTMLElement)) return false;
      node = host;
    }
  }

  function scopeRoot() { return scopes.at(-1)?.root ?? root; }

  function setup() {
    destroy?.();
    if (disposed) return;
    const current = scopeRoot();
    const bus = createIntentBus();
    engine = spatialPlugin({ root: current, pointerFollowsFocus: false, analogueScroll: false });
    destroy = engine.setup({ doc, bus, emit: init => bus.dispatch(init),
      setModality() {}, getModality: () => 'gamepad' });
    engine.onWillMove(event => {
      if (!contains(current, event.to) || !isFocusable(event.to)) event.preventDefault();
    });
  }

  function restore(element?: HTMLElement) {
    const current = scopeRoot();
    if (element && element.isConnected && contains(current, element) && isFocusable(element)) {
      element.focus({ preventScroll: true });
      if (activeElement() === element) return true;
    }
    const active = activeElement();
    return Boolean(active && contains(current, active)) || Boolean(engine?.focusFirst(current));
  }

  function remove(scope: Scope, restoreFocus = true) {
    const index = scopes.indexOf(scope);
    if (index < 0) return;
    const wasCurrent = index === scopes.length - 1;
    scopes.splice(index, 1);
    scope.unsubscribe?.();
    if (wasCurrent) {
      setup();
      if (restoreFocus) restore(scope.previous);
    }
  }

  function scroll(direction: Direction, value = 1) {
    const current = scopeRoot();
    const win = doc.defaultView!;
    const horizontal = direction === 'left' || direction === 'right';
    const sign = direction === 'left' || direction === 'up' ? -1 : 1;
    let node = activeElement();
    if (!node || !contains(current, node)) node = current;
    while (node) {
      const style = win.getComputedStyle(node);
      const viewport = horizontal ? node.clientWidth : node.clientHeight;
      const size = horizontal ? node.scrollWidth : node.scrollHeight;
      const position = horizontal ? node.scrollLeft : node.scrollTop;
      const rtl = horizontal && style.direction === 'rtl';
      const low = rtl ? viewport - size : 0;
      const high = rtl ? 0 : size - viewport;
      if (/^(auto|scroll)$/u.test(horizontal ? style.overflowX : style.overflowY) &&
          size > viewport && (sign < 0 ? position > low + 0.5 : position < high - 0.5)) {
        const amount = sign * scrollStep * Math.max(0, Math.min(1, value));
        if (!amount) return false;
        node.scrollBy(horizontal ? { left: amount, behavior: 'instant' } : { top: amount, behavior: 'instant' });
        return true;
      }
      if (node === current) break;
      const parent: Element | undefined = node.parentElement ?? (node.getRootNode() as ShadowRoot).host;
      node = parent instanceof win.HTMLElement && contains(current, parent) ? parent : undefined;
    }
    return false;
  }

  setup();
  return {
    /** Route built-in navigation actions here from an application context. */
    handle(event: ActionEvent<string, string>): boolean {
      if (disposed || event.phase === 'release') return false;
      const top = scopes.at(-1);
      if (top?.modal && !top.modal.open) remove(top);
      const current = scopeRoot();
      if (!current.isConnected) return false;
      if (event.action === 'navigate' && event.direction) return engine?.move(event.direction) ?? false;
      if (event.action === 'scroll' && event.direction) return scroll(event.direction, event.value);
      if (event.phase !== 'press' || (event.source.kind !== 'gamepad' && event.source.kind !== 'remote')) return false;
      if (event.action === 'back') {
        const scope = scopes.at(-1);
        if (scope?.modal?.open) {
          if (typeof scope.modal.requestClose === 'function') scope.modal.requestClose();
          else if (scope.modal.dispatchEvent(new Event('cancel', { cancelable: true }))) scope.modal.close();
          if (!scope.modal.open) remove(scope);
          return true;
        }
      }
      if (event.action === 'activate') {
        const element = activeElement();
        if (element && contains(current, element) && element.matches(activatable) && isFocusable(element) &&
            !element.closest('[aria-disabled="true"]')) { element.click(); return true; }
      }
      return false;
    },
    /** Restrict navigation to a mounted area until the returned function is called. */
    pushScope(element: HTMLElement) {
      if (disposed || element.ownerDocument !== doc || !element.isConnected || !contains(scopeRoot(), element)) {
        throw new Error('Expected a connected focus scope inside the active root');
      }
      const scope = { root: element, previous: activeElement() };
      scopes.push(scope);
      setup();
      restore();
      return () => remove(scope);
    },
    /** Open a native modal. The browser owns Tab confinement and Escape behavior. */
    openModal(dialog: HTMLDialogElement) {
      if (disposed || !dialog.isConnected || dialog.ownerDocument !== doc || dialog.open) {
        throw new Error('Expected a closed, connected dialog in the same document');
      }
      const scope: Scope = { root: dialog, modal: dialog, previous: activeElement() };
      const onClose = () => remove(scope);
      dialog.showModal();
      dialog.addEventListener('close', onClose, { once: true });
      scope.unsubscribe = () => dialog.removeEventListener('close', onClose);
      scopes.push(scope);
      setup();
      return () => { dialog.close(); remove(scope); };
    },
    /** Replace a view root and restore by data-cvit-focus (or id) when the key still exists. */
    replaceRoot(next: HTMLElement, focusKey?: string) {
      if (disposed || scopes.length || next.ownerDocument !== doc || !next.isConnected) {
        throw new Error('Expected a connected root in the same document with all scopes closed');
      }
      const previous = activeElement();
      const key = focusKey ?? (previous && contains(root, previous) ? previous.dataset.cvitFocus ?? previous.id : undefined);
      root = next;
      setup();
      const candidate = key ? Array.from(next.querySelectorAll<HTMLElement>('[data-cvit-focus], [id]'))
        .find(element => (element.dataset.cvitFocus ?? element.id) === key) : undefined;
      return restore(candidate);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const scope of scopes.splice(0).reverse()) {
        scope.unsubscribe?.();
        scope.modal?.close();
      }
      destroy?.();
      destroy = undefined;
      engine = undefined;
    },
  };
}
