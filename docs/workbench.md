# Input Workbench

Run the workbench from the source checkout.

```sh
npm ci
npm run demo
```

Open the loopback URL printed by the command. The browser loads the same build used for the package. The workbench keeps the trace and bindings in the current tab. Download either one explicitly to keep a copy.

| Test | Try this | Expected result |
| --- | --- | --- |
| Spatial focus | Select **Focus test area**, then press an arrow or use the virtual D-pad. | Focus moves to a visible control. The focus indicator and inspector show the result. |
| Native keyboard | Use Tab and Enter on the chapter buttons. | Tab follows native order. Enter activates the focused button. Native events that never enter the action router do not appear in the inspector. |
| Physical controller | Connect a standard-mapped controller, focus the page and press a button to expose it to the browser. Try D-pad, A, B and LB/RB. | The device count updates. A activates the focused control, B closes the owned modal, and the shoulder buttons switch chapters. |
| Virtual controller | Select a direction, A, B, Previous or Next in **Virtual gamepad**. Hold a direction on a pointer device. | Events are labeled **Virtual gamepad**. A held direction shows `repeat` after `press`, then `release` when applicable. |
| Analog scroll | Open **Analog scroll test**. Use the D-pad to move Down from the excerpt to **Magnitude**, then use Left or Right to adjust it. Continue Down to the scroll buttons. With a keyboard, use Tab between controls and arrows on the slider. | The excerpt scrolls, the selected scroll button keeps focus, and the trace shows the mapped direction and normalized value. |
| Modal | Open **Reading settings**, use Tab inside it and close with Escape, gamepad B or **Simulate B**. | The dialog owns focus while open. Closing returns focus to its trigger. Mapped modal actions use the `settings` context. |
| Route replacement | Focus a chapter button and use Next or Previous. | The reading view is replaced and a corresponding focus target is restored. An already held control stays fenced until release. |
| Remapping | Choose a Bookmark key, select **Apply**, return focus to the test area and press that key. | Bookmark toggles and `bookmark` appears in the inspector. **Reset** restores the default mapping. **Mapping JSON** shows and exports the active configuration. |
| Native editing | Type in **Reading note** and try selection, arrows or an input method. | Editing remains native. Typed content never appears in the trace. |
| Dictation workflow | Select **Simulate dictation**. Activate the focused **Cancel dictation** button to discard the sample, or move to **Insert text** once a result is ready. | Cancel works during preview and after the result is ready. It returns focus to **Simulate dictation** and leaves the note intact. |

The **Action inspector** displays the latest 80 mapped events, newest first. **Consumed** means the application handled the action. **Passed through** means it did not consume it. The JSON export lists events in chronological order and omits raw keys, controller IDs and editor text. Open the [compatibility matrix](compatibility.md) for the difference between simulated and physical checks.

## Optional haptics

For a local test, build Cvit Haptics and copy its `dist/` contents into `examples/optional/haptics/`. Append `?haptics=1` to the workbench URL and select **Enable haptics**. A supported physical controller can receive feedback for a completed action, such as switching chapters using A. The virtual controller has no physical target. The default workbench loads without the optional build.
