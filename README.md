# Cvit Input

Map keyboard, gamepad and compatible remote input to actions in your web app. Add spatial navigation when you want direction buttons to move real browser focus through a shelf, grid or dialog.

Open-source developer tools by Slovocvit. Helping software bloom.

- [Documentation](docs/index.md)
- [Try the Input Workbench](docs/workbench.md)

## Install the release candidate

Use Node.js 24 with npm for development. Run `npm ci` and `npm pack` in this repository. In a separate app, install the resulting `cvit-input-0.1.0.tgz` with `npm install /path/to/cvit-input-0.1.0.tgz`.

| Import | Use |
| --- | --- |
| `@cvit/input` | Typed actions and contexts, serializable bindings, explicit adapters |
| `@cvit/input/browser` | Keyboard, pointer modality and Gamepad API adapters, plus a convenience factory |
| `@cvit/input/dom` | Scoped DOM focus, direction, scrolling and native dialog support |

Create browser owners when your UI mounts and dispose of them when it unmounts. All three entry points can be imported during server-side rendering.

```ts
import { createBrowserInput } from '@cvit/input/browser';
import { createDomNavigation } from '@cvit/input/dom';

const root = document.querySelector<HTMLElement>('#reading-controls')!;
const input = createBrowserInput({ root });
const navigation = createDomNavigation({ root });
input.pushContext('default', event => navigation.handle(event));

// On unmount, call input.dispose() and navigation.dispose().
```

For action routing alone, use `createInput` with your own adapters or `createBrowserInput` with application handlers. The library never sends telemetry, fingerprints hardware, stores mappings or makes network requests. Compatible directional remotes use keyboard or gamepad signals exposed by the browser.

## Develop and verify

```sh
npm ci
npm run demo
npm test
npm run test:browser
npm run test:package
npm pack --dry-run
```

Browser tests use Chrome or Chromium already installed on the machine, or the Playwright browser when installed. Set `CVIT_TEST_CHROMIUM` to use a particular executable. See the [API](docs/api.md), [compatibility results](docs/compatibility.md) and [contribution guide](CONTRIBUTING.md).

## Credits & Attribution

If you use this library in your product, we'd appreciate a mention in your open-source credits, documentation, or acknowledgements. Attribution beyond the licence requirements is appreciated, but not required.

You may use a plain text **Built with Cvit** badge or credit. Original code is licensed under the [MIT License](LICENSE). See [Third-party notices](THIRD_PARTY_NOTICES.md).
