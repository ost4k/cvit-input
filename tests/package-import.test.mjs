import test from 'node:test';
import assert from 'node:assert/strict';

test('all package entry points import without browser globals', async () => {
  assert.equal(globalThis.window, undefined);
  assert.equal(globalThis.document, undefined);
  const [core, browser, dom] = await Promise.all([
    import('@cvit/input'), import('@cvit/input/browser'), import('@cvit/input/dom'),
  ]);
  assert.equal(typeof core.createInput, 'function');
  assert.equal(typeof browser.createBrowserInput, 'function');
  assert.equal(typeof dom.createDomNavigation, 'function');
  const input = browser.createBrowserInput();
  assert.deepEqual(input.getCapabilities(), { keyboard: false, pointer: false,
    gamepad: { available: false, controllers: [] } });
  input.dispose();
});
