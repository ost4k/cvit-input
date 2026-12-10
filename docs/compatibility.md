# Compatibility

| Scenario | Verification | Environment |
| --- | --- | --- |
| Native Tab, Enter and Space, directional movement, modal focus and Escape, editing | Verified with browser-driven keyboard input and accessibility snapshots. IME and modified-event routing use synthetic events. | Chrome 158.0.8127.108 on Windows, Playwright |
| Pointer and touch modality | A browser-driven mouse click and emulated touch tap updated modality and activated the same control once per interaction. | Chrome 158.0.8127.108 on Windows, Playwright |
| Gamepad navigation, ownership, connect and disconnect, slot reuse, hold and repeat, hiding and resume | Verified with simulated Gamepad API snapshots and lifecycle events. | Node test host with standard and custom mapping fixtures |
| Physical standard-mapped gamepad | Passed a live directional move and activation on the focused button using `tools/qualify-gamepad.mjs`. The probe deliberately did not collect model identifiers. Windows separately listed `Xbox Wireless Controller` on Bluetooth. | Chrome 158.0.8127.108 on Windows 11 build 26320, standard mapping |
| Workbench physical gamepad walkthrough | The project owner confirmed focusing and activating controls, opening the settings dialog, closing it with B and using all inspector buttons on 2026-12-10. | Manual workbench check. Exact device and browser version were not recorded for this run. |
| Other physical gamepads and directional remotes | Unverified. The browser must expose a compatible mapping or the application must supply one. | Device and transport qualification pending |
| Screen readers | Browser accessibility roles, names and DOM focus checked. Assistive technology sessions are pending. | Chromium accessibility tree |
| Haptics and dictation | The optional bridge sent one rumble request to a simulated actuator through an independent Cvit Haptics build. Mock dictation was verified through browser preview, cancellation and explicit insertion. | Chrome 158.0.8127.108 with Cvit Haptics 0.3.0 for the optional check |

Record model, OS, browser version, mapping and transport for each new physical check. A keyboard signal from a remote is supported to the extent the browser exposes a compatible key. To reproduce the live check, build the library and run `node tools/qualify-gamepad.mjs /path/to/chromium`.
