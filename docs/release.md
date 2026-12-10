# Release candidate checks

1. Run unit, browser and isolated package checks under the pinned development runtime. Verify compressed budgets, optional DOM dependency containment, tree-shaking, clean consumer install and SSR imports. Run the comparison PoC if the spatial implementation changes.
2. Check exact package contents, source history and intended public repository for private Reader source, non-public data and credentials. Confirm notices, dependency provenance and private vulnerability reporting. Update the compatibility matrix with verified combinations. The demo and PoC are maintained in source. The npm tarball ships runtime files, declarations and package documentation.
3. Confirm release owner approval, trademark clearance, control of the intended public GitHub namespace and the `@cvit` npm scope. Keep `private: true` during review. A separately approved release can remove that guard, configure package metadata for the verified public repository and publish the reviewed artifact.
4. After approved publication, verify an installation from the registry and all exports. Version independently with SemVer and document breaking changes and migration. For a published regression, identify the last good version and prepare a corrective release or deprecation where appropriate.

Reader and Design System consumption, Svelte bindings, native adapters and publication are follow-up work. See [Reader #106](https://github.com/ost4k/reader/issues/106) and [Reader #138](https://github.com/ost4k/reader/issues/138).
