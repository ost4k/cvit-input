import type { ActionName, Binding, ContextName, Direction, Mapping } from './types.js';

export const actions = ['navigate', 'activate', 'back', 'scroll', 'next', 'previous', 'menu'] as const;
const directions: readonly Direction[] = ['up', 'down', 'left', 'right'];

const defaults: Binding[] = [];
for (const direction of directions) {
  const arrow = `Arrow${direction[0].toUpperCase()}${direction.slice(1)}`;
  for (const control of [`key:${arrow}`, `pad:direction:${direction}`]) {
    defaults.push({ context: 'default', control, action: 'navigate', direction, repeat: true });
  }
  defaults.push({ context: 'default', control: `pad:right:${direction}`, action: 'scroll', direction, repeat: true });
}
for (const [control, action] of [
  ['key:Enter', 'activate'], ['key: ', 'activate'], ['pad:a', 'activate'],
  ['key:Escape', 'back'], ['pad:b', 'back'], ['pad:start', 'menu'],
  ['pad:rb', 'next'], ['pad:lb', 'previous'],
] as const) defaults.push({ context: 'default', control, action });

export const defaultMapping: Mapping = Object.freeze({
  version: 1, bindings: Object.freeze(defaults.map(binding => Object.freeze(binding))),
});

/** Parse untrusted JSON using the action and context names registered by the application. */
export function parseMapping<A extends string = never, C extends string = never>(
  data: unknown,
  names: { actions?: readonly A[]; contexts?: readonly C[] } = {},
): Mapping<A, C> {
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 ||
      !('bindings' in data) || !Array.isArray(data.bindings)) throw new TypeError('Expected input mapping version 1');
  const allowedActions = new Set<string>([...actions, ...names.actions ?? []]);
  const allowedContexts = new Set<string>(['default', ...names.contexts ?? []]);
  const seen = new Set<string>();
  const bindings = (data.bindings as Record<string, unknown>[]).map((binding, index): Binding<A, C> => {
    if (!binding || typeof binding !== 'object') throw new TypeError(`Invalid input binding ${index}`);
    const { context, control, action, direction, repeat } = binding;
    if (typeof context !== 'string' || !allowedContexts.has(context) ||
        typeof control !== 'string' || control.trim().length === 0 || control.length > 128 ||
        typeof action !== 'string' || !allowedActions.has(action) ||
        (direction !== undefined && !directions.includes(direction as Direction)) ||
        ((action === 'navigate' || action === 'scroll') && direction === undefined) ||
        (repeat !== undefined && typeof repeat !== 'boolean')) throw new TypeError(`Invalid input binding ${index}`);
    const key = JSON.stringify([context, control]);
    if (seen.has(key)) throw new TypeError(`Duplicate input binding ${index}`);
    seen.add(key);
    return { context: context as ContextName<C>, control, action: action as ActionName<A>,
      ...(direction !== undefined ? { direction: direction as Direction } : {}),
      ...(repeat !== undefined ? { repeat } : {}) };
  });
  return { version: 1, bindings };
}
