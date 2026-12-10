# Examples

Run `npm run demo` and open the loopback URL it prints. Follow the [workbench guide](../docs/workbench.md) to test physical and virtual controllers, focus, keyboard behavior, remapping and the action inspector.

Run `node examples/mock-adapter.mjs` to see the same action contract in a Node consumer with a mock gamepad adapter.

To try optional feedback, build Cvit Haptics and copy the contents of its `dist/` to `examples/optional/haptics/` (ignored by Git). Open `/examples/index.html?haptics=1` and select **Enable haptics**. The demo bridge resolves a Haptics controller token during input and uses it for feedback on a completed action.
