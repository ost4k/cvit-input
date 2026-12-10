# ADR 001. Web input and optional spatial navigation

Accepted for the local 0.1.0 implementation on 2026-12-10. Publication remains subject to the release review in [Reader #106](https://github.com/ost4k/reader/issues/106). [Reader #143](https://github.com/ost4k/reader/issues/143) owns the future platform rollout.

## Comparison

The standalone Chromium fixture compares real focus in a grid, scrolling shelf, native modal and replacement view. It also dispatches keyboard events from a text field. Run the fixture after installing its pinned tools in the disposable workspace:

```sh
npm install --prefix .local/tmp/input-poc --ignore-scripts --no-audit --no-fund --save-exact @standarx/nav@0.4.1 @noriginmedia/norigin-spatial-navigation-core@4.2.1 @repcomm/gameinput-ts@1.10.4 esbuild@0.28.2
node tools/spatial-poc.mjs /path/to/chromium
```

| Candidate | Result in the fixture | Minified / gzip |
| --- | --- | ---: |
| `@standarx/nav@0.4.1` (MIT) | Direct spatial plugin moved real focus through the grid, skipped a disabled button, moved along the shelf and stayed in the mounted dialog. Editor, IME and modified key events passed through because the candidate's document input system was never mounted. Focus restoration after replacing the view was explicit. | 10,901 / 4,521 bytes |
| `@noriginmedia/norigin-spatial-navigation-core@4.2.1` (MIT, with `lodash-es`) | The tested adapter required a registration record for each element. Its default window listener canceled mapped arrow events in the editor, including composition and modified events. The first wrapper did not pass the grid, shelf or dialog movement checks. A custom layout and keyboard adapter could change these results. | 53,278 / 17,207 bytes |
| `@repcomm/gameinput-ts@1.10.4` (Unlicense) | JSON mappings are a useful precedent. In the browser the second `GamePadManager` construction threw. The shipped implementation uses a singleton and logs raw gamepad objects on connect. Size covers the manager export only. | 1,530 / 604 bytes |

Sizes are candidate export bundles produced by esbuild, minified for browsers and measured with gzip. The fixture uses synthetic events and does not qualify physical devices or assistive technology. See upstream [StandarNav](https://github.com/miralabs-tech/standarnav), [Norigin](https://github.com/NoriginMedia/Norigin-Spatial-Navigation) and [gameinput-ts](https://github.com/RepComm/gameinput-ts).

At review, StandarNav 0.4.1 was published 2026-11-11 and its upstream default branch showed activity on 2026-12-10. Its manifest includes unit, browser and package checks. Norigin core 4.2.1 and its upstream check were dated 2026-11-17, and the npm build includes test declarations for geometry, service behavior and RTL. The gameinput-ts publication and upstream check were dated 2021-07-30, with no test command in the examined package. Release dates describe maintenance evidence, while the local fixture establishes the behavior used in the decision.

## Decision

- `@cvit/input` owns semantic action routing, context priority, physical sample interpretation and schema-versioned mapping. It uses explicit adapters and accepts typed application action and context names. Event phases are press, release and repeat, with an optional normalized analog value.
- `@cvit/input/browser` owns event and polling lifecycles. Only a synchronously consumed action may cancel a browser event. Browser defaults remain authoritative for typing, IME, Tab, native shortcuts and native activation. Session-scoped identities are distinct from browser slot indexes. On disconnect, visibility loss and context changes, stale held inputs must return to neutral before they can initiate a new action.
- `@cvit/input/dom` reuses the pinned StandarNav spatial plugin behind a scoped facade. Bundle only the needed implementation into the DOM output and include its license. The core and browser entry points do not load it. The facade owns modal priority, activation, scrolling and the application-facing focus restoration contract. Use native `showModal()` for modal confinement and Tab semantics.
- Consumers own feature settings, remapping storage, view boundaries and side effects. Haptics routing lives in a demo bridge, which captures the Haptics token during input dispatch. Speech is represented by mock application state. There is no telemetry, device fingerprinting or background networking.

Verify independent installation, SSR-safe imports, tree-shaking and the compressed budgets for full entry points: 4 KiB core, 8 KiB browser, 9 KiB DOM. Validate the DOM budget with the pinned spatial implementation included. For a dependency upgrade, rerun the comparison and the package/browser checks. Physical support claims require the browser, OS, device and transport to be recorded.
