import { createInput } from './core/input.js';
import type { InputOptions } from './core/input.js';
import { createGamepadAdapter } from './adapters/gamepad.js';
import type { GamepadOptions } from './adapters/gamepad.js';
import { createKeyboardAdapter } from './adapters/keyboard.js';
import type { KeyboardOptions } from './adapters/keyboard.js';
import { createPointerAdapter } from './adapters/modality.js';

export { createGamepadAdapter, standardGamepadMapping } from './adapters/gamepad.js';
export type { GamepadSource, GamepadOptions, GamepadMapping, GamepadCapabilities } from './adapters/gamepad.js';
export { createKeyboardAdapter } from './adapters/keyboard.js';
export type { KeyboardOptions } from './adapters/keyboard.js';
export { createPointerAdapter } from './adapters/modality.js';

export interface BrowserInputOptions<A extends string = never, C extends string = never> extends InputOptions<A, C>, KeyboardOptions {
  readonly keyboard?: boolean;
  readonly pointer?: boolean;
  readonly gamepad?: false | GamepadOptions;
}

export function createBrowserInput<A extends string = never, C extends string = never>({
  root, isRemote, mapping, adapters = [], keyboard = true, pointer = true, gamepad = {},
}: BrowserInputOptions<A, C> = {}) {
  const doc = root?.nodeType === 9 ? root as Document : root?.ownerDocument ?? globalThis.document;
  const gamepadAdapter = gamepad === false ? undefined : createGamepadAdapter({ window: doc?.defaultView ?? undefined, ...gamepad });
  const input = createInput<A, C>({ mapping, adapters: [
    ...(keyboard ? [createKeyboardAdapter({ root, isRemote })] : []),
    ...(pointer ? [createPointerAdapter(root)] : []),
    ...(gamepadAdapter ? [gamepadAdapter] : []),
    ...adapters,
  ] });
  let mounted = true;
  return {
    ...input,
    get source() { return input.source; },
    getControllerIndex: gamepadAdapter?.getControllerIndex,
    getCapabilities() {
      return {
        keyboard: mounted && keyboard && !!doc,
        pointer: mounted && pointer && typeof doc?.defaultView?.PointerEvent === 'function',
        gamepad: gamepadAdapter?.getCapabilities() ?? { available: false, controllers: [] },
      };
    },
    dispose() { mounted = false; input.dispose(); },
  };
}
