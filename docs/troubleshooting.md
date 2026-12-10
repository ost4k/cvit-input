# Troubleshooting

## A connected controller does not show up

Focus the page, press and release a button and check **Gamepads** in the workbench. The browser decides when to expose controllers. The browser adapter looks for standard mappings by default. Check the [compatibility matrix](compatibility.md) or supply a tested custom mapping for a device the default adapter does not recognize.

## A mapped action appears but nothing moves

Check which element is focused and which context handled the action. A scope boundary can leave no target in that direction. Open the workbench inspector to distinguish a consumed action from one that passed through. For a custom context, verify that the mapping includes the context name and control.

## An arrow key moves a text cursor instead of focus

This is expected inside an editor. Use Tab to move to a button in the test scope, then try again. Native keyboard activation may work without creating a mapped action in the inspector.

## A button does not repeat after switching views

Release and press again. Context changes and map updates fence inputs that were already held. Call `resetHeld()` when replacing a view without changing its registered contexts.

## Focus returns to a different element

Choose a stable `data-cvit-focus` value or element ID in both views. Pass the focus key to `replaceRoot()` when the old element may already be detached. Use `openModal()` for a native `<dialog>` and release the matching input context when it closes.

## There is no haptic feedback

Use a physical device with a supported Haptics target and explicitly enable feedback. If you integrate both libraries, resolve the Haptics token during the Input action. Use that token for the eventual outcome so a reconnected controller does not receive feedback intended for the previous session.
