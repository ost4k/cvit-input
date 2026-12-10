# Cvit Input

Normalized input actions and accessible spatial navigation for web apps.

Open-source developer tools by Slovocvit. Helping software bloom.

This repository contains the initial TypeScript package scaffold for `@cvit/input`. The public API and adapters are planned.

## Local development

Use Node.js 24 with npm.

```sh
npm ci
npm test
npm pack --dry-run
```

The test builds the package and checks that its entry point loads without a browser. See the [implementation plan](docs/implementation.md) for the code layout and planned verification.

## Credits & Attribution

If you use this library in your product, we'd appreciate a mention in your open-source credits, documentation, or acknowledgements. Attribution beyond the licence requirements is appreciated, but not required.

Original code is licensed under the [MIT License](LICENSE). See [Third-party notices](THIRD_PARTY_NOTICES.md) for dependency information.
