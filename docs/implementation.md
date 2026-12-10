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
