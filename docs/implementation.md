# Implementation plan

## Source layout

| Path | Responsibility |
| --- | --- |
| `src/core/` | Semantic actions, contextual bindings, remapping, deadzones, hysteresis and repeat. |
| `src/adapters/` | Keyboard, Gamepad API and input modality. Compatible remotes use keyboard or gamepad signals. |
| `src/dom/` | Real DOM focus, spatial navigation, modal priority, scrolling and focus restoration. |
| `tests/` | Package smoke test and future unit, adapter and browser tests. |
| `examples/` | Consumer demo plan. |

Keep the core independent of DOM and browser globals. Register browser adapters explicitly and keep browser access out of package import so server-side rendering can load the entry point.

## Platform extension proposal

The web package is the first deliverable. Android and Windows are planned follow-up targets. The following boundaries are proposed for the first API contract.

- Device adapters translate host input into normalized buttons, axes and timestamps. Define ranges, time units and device connect/disconnect semantics in the contract. The portable core turns these samples into actions using contextual bindings, remapping, deadzones, hysteresis and repeat. Use an explicit clock input so event sequences can be replayed in tests.
- The web integration owns DOM focus, modal handling, scrolling, IME and native shortcuts. A future Android or Windows integration owns the equivalent behavior through its UI toolkit. Each host adapter owns event subscriptions, polling and lifecycle cleanup.
- Expose input-source context as optional data for consumers that also use haptics. Keep device-specific objects inside each adapter and use device identifiers scoped to the active session.

Start with the TypeScript core and keep action mapping fixtures independent of the browser. Cover a held button, neutral drift, repeated input, a context switch and controller disconnect. When the first native consumer is scoped, compare a conforming implementation with extracting the normalization and mapping logic into a Rust crate. Native bindings can expose the same behavior to Android and Windows. A Wasm binding can sit behind the TypeScript API if its bundle, initialization and per-frame costs meet the web budget.

## First proof of concept

Compare StandarNav and Norigin Spatial Navigation on focus scopes, dialogs and navigation after route changes. Review gameinput-ts for controller mappings. Record the measured bundle cost, behavior and licensing of each candidate before selecting an implementation or writing an engine. Define the public contract and mock adapter tests before exposing an API.

## Hardware checks

| Candidate | Status |
| --- | --- |
| Keyboard | Unverified |
| Standard-mapped gamepad | Unverified |
| Compatible directional remote | Unverified |
| Pointer and touch modality | Unverified |

Record the browser version, OS, device model and connection type for every verification result.

## Release preparation

Review namespace availability, license and attribution, third-party dependencies, and repository contents before publication. Set up independent versioning and the npm release workflow once the public API and acceptance checks are ready.
