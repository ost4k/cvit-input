# Examples

After `npm run build`, run `node tools/serve-demo.mjs` and open the loopback URL it prints. Browse chapters with arrows or a standard-mapped controller. Open the settings dialog and try Escape, B and Tab. Use the notes field to check editing. Simulated dictation displays a preview, supports cancellation and inserts text after confirmation.

Run `node examples/mock-adapter.mjs` to see the same action contract in a Node consumer with a mock gamepad adapter.

To try optional feedback, build Cvit Haptics and copy the contents of its `dist/` to `examples/optional/haptics/` (ignored by Git). Open `/examples/index.html?haptics=1` and select **Enable haptics**. The demo bridge resolves a Haptics controller token during input and uses it for feedback on a completed action.
