# Contributing to Cvit Input

Run the local checks in the [README](README.md) before submitting changes. Describe the behavior the change adds or fixes and include the checks you ran.

Discuss proposed public API or adapter changes before implementing them. If your change adds a dependency or copies third-party code, record its source and license in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). For hardware support claims, include the device model, OS, browser, connection type and test result.

Exercise new adapters with neutral and held input, pause and resume, disconnection and disposal. Use an independent consumer or the demo to verify the public API. Give the application explicit control over registration and teardown. Keep adapters local to the device and avoid device identifiers, telemetry and unnecessary requests.
