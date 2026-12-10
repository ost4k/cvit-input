# Cvit Input API

## Actions, contexts and adapters

`createInput<CustomAction, CustomContext>({ mapping, adapters })` creates an independent action router. Both type parameters are unions of application string literals. Built-in actions are `navigate`, `activate`, `back`, `scroll`, `next`, `previous` and `menu`. The built-in context is `default`. `navigate` and `scroll` have a direction. Applications decide what the other actions do.

```ts
import { createInput, defaultMapping, parseMapping } from '@cvit/input';

const mapping = parseMapping({ version: 1, bindings: [
  ...defaultMapping.bindings,
  { context: 'chapter', action: 'bookmark', control: 'key:b' },
] }, { actions: ['bookmark'], contexts: ['chapter'] });

const input = createInput({ mapping });
const leave = input.pushContext('chapter', event => {
  if (event.action !== 'bookmark' || event.phase !== 'press') return false;
  toggleBookmark();
  return true;
}, { priority: 10 });
```

`pushContext(name, handler, { priority, exclusive })` returns a function that removes the registration. Higher priority runs first. At equal priority, newer registrations run first. `true` consumes the action. `false` and `undefined` allow the next context to handle it. An exclusive context ends routing to lower contexts while leaving unconsumed browser behavior available. Changing contexts or updating a map fences held controls until their release. Call `resetHeld()` when changing a view while retaining its context registrations.

An action event carries `action`, `context`, `control`, `phase`, `source`, `time`, an optional `direction` and an optional analog `value`. Phase is `press`, `release` or `repeat`. Time is the adapter's monotonic timestamp in milliseconds. Browser gamepad magnitudes are in `[0, 1]` with direction represented separately. Set `repeat: true` in the binding to receive repeats. Release is delivered for a press observed in the same context revision. Hiding, disconnection and route changes cancel held input without generating action events. Clear any application-owned held UI on its own lifecycle.

An adapter implements `start(host)` and returns its teardown. `host.emit(sample)` returns synchronous consumption. To submit a batch, capture `host.revision` before sampling and pass it as the second argument to `host.emit`. Samples from that batch cannot trigger an action in a context installed during dispatch. Call `cancelControl` or `forgetSource` on interruption. `reportSource` updates modality without an action. Mock adapters use the same API. `source` and `onSourceChange` expose the latest modality, which can become `undefined` when its session ends. Stop all adapters with `dispose()`.

`parseMapping` validates schema version `1`, registered names, directions and uniqueness of context-control pairs. Pass the result to `createInput` or `setMapping`. The application owns storage, migrations, default selection and remapping UI.

## Browser devices

`createBrowserInput({ root, mapping, adapters, keyboard, pointer, gamepad, isRemote })` adds browser adapters on construction. `root` scopes keyboard and pointer events. The gamepad adapter sees controllers exposed to the document. Disable individual adapters or use `createInput` with `createKeyboardAdapter`, `createPointerAdapter` and `createGamepadAdapter` explicitly. `isRemote` can classify known keyboard signals from a compatible device.

`getCapabilities()` reports availability without probing hardware or starting another polling loop. The gamepad capability distinguishes API availability from observed supported controllers and lists only opaque session references. An empty list can mean no controller is exposed yet, the app is paused, or the available mappings do not recognize a device. `getGamepads()` errors leave gamepad input inactive until the next lifecycle or connection check.

Keyboard control names use `KeyboardEvent.key` with the `key:` prefix. Examples include `key:ArrowRight`, `key:b` and `key: ` for Space. Browser `preventDefault()` is called only for a consumed action. Tab, text editing, composition, modifiers, native control activation and directional ARIA widgets retain their usual behavior. The default mapping leaves Page Up, Page Down and the keyboard context menu to the browser. Pointer and touch update modality while preserving native handling.

The browser adapter recognizes the standard gamepad mapping by default. D-pad and left stick share `pad:direction:{direction}` to avoid duplicate navigation. The right stick uses `pad:right:{direction}`. Buttons are `pad:a`, `pad:b`, `pad:x`, `pad:y`, `pad:lb`, `pad:rb`, `pad:lt`, `pad:rt`, `pad:select`, `pad:start`, `pad:ls` and `pad:rs`. Supply ordered `mappings` with `supports(gamepad)` and `sample(gamepad)` to opt in to additional mappings. Return a bounded, stable set of control names and positive normalized values. Do not store hardware identifiers.

Default engage and release thresholds are 0.55 and 0.35. Default repeat delay and interval are 350 and 100 milliseconds. A held control must return to neutral after detection and resume. The first deliberate press claims the active controller. Simultaneous presses are resolved in browser index order. A new press on another controller can claim ownership when the active one is idle. Polling stops while the document is hidden or inactive and when no supported controller is available.

Input's `controllerId` is an opaque session ID. `getControllerIndex(source)` resolves its available browser slot during an action and returns `undefined` when the session has expired. If using Cvit Haptics, resolve its own token from that index during the same action. Carry the Haptics token to the outcome handler. Keep the two IDs in their respective APIs and avoid resolving saved browser indexes after asynchronous work.

## DOM navigation

`createDomNavigation({ root, scrollStep })` returns `handle`, `pushScope`, `openModal`, `replaceRoot` and `dispose`. Call `handle(event)` from an application context. It consumes successful directional movement, supported scrolling within the current root, activation of an enabled control by gamepad or remote, and Back in an owned modal. Keyboard activation stays native. Application handlers can control actions with significant effects, such as leaving the view or submitting data.

`pushScope(element)` restricts directional movement to a subtree and returns its teardown. `openModal(dialog)` opens a native dialog and returns a close function. The browser confines Tab and handles Escape. Push an exclusive Input context when opening a dialog and remove it on `close` to fence held controls across both transitions. `replaceRoot(next, focusKey?)` restores focus by `data-cvit-focus` or `id` when the key still exists. It otherwise picks an available focusable element. Pass the key explicitly if the previous view was already detached. `dispose()` closes owned dialogs and releases spatial navigation state.
