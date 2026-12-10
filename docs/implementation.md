# Implementation plan

The 0.1.0 implementation follows the [architecture decision and comparison](adr-001-input-boundaries.md). See the [API](api.md), [current compatibility results](compatibility.md) and [release checks](release.md) for the resulting contracts and evidence. The package boundaries are core (`@cvit/input`), browser adapters (`@cvit/input/browser`) and optional DOM navigation (`@cvit/input/dom`).

## Source layout

| Path | Responsibility |
| --- | --- |
| `src/core/` | Semantic actions, contextual bindings, remapping, deadzones, hysteresis and repeat. |
| `src/adapters/` | Keyboard, Gamepad API and input modality. Compatible remotes use keyboard or gamepad signals. |
| `src/dom.ts` | Real DOM focus, spatial navigation, modal priority, scrolling and focus restoration. |
| `tests/` | Unit, gamepad lifecycle and browser tests. |
| `examples/` | Standalone reading controls, mock dictation and optional local feedback. |
| `tools/` | Build, comparison PoC, package checks and local device qualification. |

Keep the core independent of DOM and browser globals. Register browser adapters explicitly and keep browser access out of package import so server-side rendering can load the entry point.

## Platform extension proposal

The web package is the first release. Android and Windows are follow-up targets.

- Device adapters translate host input into normalized controls and timestamps. The portable core provides contextual bindings, remapping, thresholds, hysteresis and repeat. Adapters supply timestamps so event sequences can be replayed in tests.
- The web integration owns DOM focus, modal handling, scrolling, IME and native shortcuts. A future Android or Windows integration owns the equivalent behavior through its UI toolkit. Each host adapter owns event subscriptions, polling and lifecycle cleanup.
- Expose input-source context as optional data for consumers that also use haptics. Keep device-specific objects inside each adapter and use device identifiers scoped to the active session.

When the first native consumer is scoped, compare a conforming implementation with extracting normalization and mapping logic into a portable crate. A Wasm binding would need to meet the web budget for bundle, initialization and per-frame costs.

## First proof of concept

The comparison tested StandarNav and Norigin Spatial Navigation on real focus, dialogs, shelves, editing and replacement views. It checked gameinput-ts for a multi-owner controller boundary. The [ADR](adr-001-input-boundaries.md) records the measurements, licenses and decision to reuse the StandarNav spatial plugin in the optional DOM entry point.

## Hardware checks

Use the [compatibility matrix](compatibility.md) to track automated and physical checks. Record the browser version, OS, device model and connection type for each physical result.

## Release preparation

See the [release checks](release.md) for evidence and publication approval. The local release candidate keeps the private guard in its manifest.
