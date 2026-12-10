import { defaultMapping } from './mapping.js';
import type { ActionHandler, Binding, ContextName, InputAdapter, InputSample, InputSource, Mapping } from './types.js';

export interface InputOptions<A extends string = never, C extends string = never> {
  readonly mapping?: Mapping<A, C>;
  readonly adapters?: readonly InputAdapter[];
}

export interface ContextOptions {
  readonly priority?: number;
  /** Stop routing to lower contexts, including when the action was not consumed. */
  readonly exclusive?: boolean;
}

function sourceKey(source: InputSource): string {
  return source.kind === 'gamepad' ? `gamepad:${source.controllerId}` : source.kind;
}

export function createInput<A extends string = never, C extends string = never>(options: InputOptions<A, C> = {}) {
  type Context = ContextOptions & { name: ContextName<C>; handle: ActionHandler<A, C>; order: number };
  type Held = { source: string; epoch: number };
  const contexts: Context[] = [];
  const held = new Map<string, Held>();
  const sourceListeners = new Set<(source: InputSource | undefined) => void>();
  const stops: (() => void)[] = [];
  let bindings: readonly Binding<A, C>[] = (options.mapping ?? defaultMapping).bindings.map(item => ({ ...item }));
  let epoch = 0;
  let order = 0;
  let disposed = false;
  let latestSource: InputSource | undefined;

  function reportSource(source: InputSource) {
    if (disposed || (latestSource && sourceKey(latestSource) === sourceKey(source))) return;
    latestSource = source;
    for (const listener of sourceListeners) listener(source);
  }

  function emit(sample: InputSample, revision = epoch): boolean {
    if (disposed) return false;
    const source = sourceKey(sample.source);
    const key = JSON.stringify([source, sample.control]);
    let state = held.get(key);
    if (sample.phase === 'press') {
      if (state) return false;
      state = { source, epoch: revision };
      held.set(key, state);
    } else {
      if (sample.phase === 'release') held.delete(key);
      if (!state || state.epoch !== epoch) return false;
    }
    if (revision !== epoch) return false;
    const dispatchEpoch = epoch;
    if (sample.phase === 'press') reportSource(sample.source);
    for (const context of [...contexts]) {
      if (dispatchEpoch !== epoch || disposed) break;
      const binding = bindings.find(item => item.context === context.name && item.control === sample.control);
      if (binding && (sample.phase !== 'repeat' || binding.repeat)) {
        if (context.handle({ ...sample, action: binding.action, context: context.name,
          ...(binding.direction ? { direction: binding.direction } : {}) }) === true) {
          return true;
        }
      }
      if (context.exclusive) break;
    }
    return false;
  }

  function forgetSource(source: InputSource) {
    const id = sourceKey(source);
    for (const [key, state] of held) if (state.source === id) held.delete(key);
    if (latestSource && sourceKey(latestSource) === id) {
      latestSource = undefined;
      for (const listener of sourceListeners) listener(undefined);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    held.clear();
    contexts.length = 0;
    sourceListeners.clear();
    latestSource = undefined;
    const errors: unknown[] = [];
    for (const stop of stops.splice(0).reverse()) {
      try { stop(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'Input adapter cleanup failed');
  }

  try {
    for (const adapter of options.adapters ?? []) stops.push(adapter.start({
      emit, reportSource, forgetSource, get revision() { return epoch; },
      cancelControl(source, control) { held.delete(JSON.stringify([sourceKey(source), control])); },
    }));
  } catch (error) {
    try { dispose(); } catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Input adapter startup failed'); }
    throw error;
  }

  return {
    emit: (sample: InputSample) => emit(sample),
    get source() { return latestSource; },
    onSourceChange(listener: (source: InputSource | undefined) => void) {
      if (!disposed) sourceListeners.add(listener);
      return () => { sourceListeners.delete(listener); };
    },
    pushContext(name: ContextName<C>, handle: ActionHandler<A, C>, settings: ContextOptions = {}) {
      if (disposed) throw new Error('Input has been disposed');
      if (!Number.isFinite(settings.priority ?? 0)) throw new RangeError('Invalid input context priority');
      const context = { ...settings, name, handle, order: ++order };
      contexts.push(context);
      contexts.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || b.order - a.order);
      epoch++;
      return () => {
        const index = contexts.indexOf(context);
        if (index >= 0) { contexts.splice(index, 1); epoch++; }
      };
    },
    setMapping(mapping: Mapping<A, C>) {
      if (disposed) return;
      bindings = mapping.bindings.map(item => ({ ...item }));
      epoch++;
    },
    /** Fence held controls when a view changes without changing the context stack. */
    resetHeld() { if (!disposed) epoch++; },
    dispose,
  };
}
