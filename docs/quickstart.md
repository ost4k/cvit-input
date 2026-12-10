# Quick start

## Install

During release review, install the tarball from the project checkout in your application directory.

```sh
npm install /path/to/cvit-input-0.1.0.tgz
```

After the package is published, use `npm install @cvit/input`. It is an ESM package with TypeScript declarations. Use a bundler that resolves package export paths. You can import all three entry points during server-side rendering. Create DOM owners after the relevant elements have mounted.

## Move focus with arrows or a controller

```html
<section id="reading-controls" aria-label="Reading controls">
  <button type="button">Previous chapter</button>
  <button type="button">Next chapter</button>
</section>
```

```ts
import { createBrowserInput } from '@cvit/input/browser';
import { createDomNavigation } from '@cvit/input/dom';

export function mountReadingControls(root: HTMLElement) {
  const input = createBrowserInput({ root });
  const navigation = createDomNavigation({ root });
  input.pushContext('default', event => navigation.handle(event));

  return () => {
    input.dispose();
    navigation.dispose();
  };
}
```

Mount with `mountReadingControls` and call the returned function when the view unmounts. Use Tab to enter the region. Arrow keys or a standard-mapped controller move focus. Enter and Space keep their usual behavior on native buttons. Give each button its usual click handler so keyboard, pointer and controller activation reach the same application behavior.

## Handle actions without DOM navigation

`createBrowserInput()` can route actions straight to application code. Import `createInput()` from `@cvit/input` if you supply your own adapters and want an entry point without browser types.

```ts
const input = createBrowserInput();
const remove = input.pushContext('default', event => {
  if (event.action !== 'next' || event.phase !== 'press') return false;
  return advanceChapter(); // Return true only when the app handles the action.
});
```

Call `remove()` when leaving the context or `input.dispose()` when removing the owner. See the [API reference](api.md) for custom action names, modal contexts and remapping. For a runnable example, use the [Input Workbench](workbench.md).
