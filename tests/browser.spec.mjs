import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { serveDemo } from '../tools/serve-demo.mjs';

let browser;
let server;
let origin;
const executablePath = process.env.CVIT_TEST_USE_BUNDLED === '1' ? undefined : process.env.CVIT_TEST_CHROMIUM ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(existsSync);

before(async () => {
  browser = await chromium.launch({ executablePath });
  server = await serveDemo();
  origin = server.origin;
  console.log(`Chromium ${browser.version()}`);
});

after(async () => {
  await browser?.close();
  await server?.close();
});

test('native keyboard activation and Tab remain accessible while scoped arrows move real focus', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/examples/index.html`);
    await page.getByRole('link', { name: 'Focus test area' }).focus();
    await page.keyboard.press('Enter');
    assert.match(await page.locator(':focus').ariaSnapshot(), /Current · Chapter 1/u);
    await page.keyboard.press('Tab');
    assert.match(await page.locator(':focus').ariaSnapshot(), /Chapter 2/u);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator(':focus').ariaSnapshot(), /Chapter 2/u);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('article h2').textContent(), 'Chapter 2');
    assert.match(await page.locator(':focus').ariaSnapshot(), /Current · Chapter 2/u);
    await page.getByRole('button', { name: 'Bookmark' }).focus();
    await page.keyboard.press('Space');
    assert.equal(await page.getByRole('button', { name: 'Bookmark' }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Reading settings' }).focus();
    await page.keyboard.press('Enter');
    assert.match(await page.getByRole('dialog').ariaSnapshot(), /Reading settings/u);
    for (let n = 0; n < 4; n++) {
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('dialog').evaluate(node => node.contains(document.activeElement) || document.activeElement === document.body), true);
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.match(await page.locator(':focus').ariaSnapshot(), /Reading settings/u);
  } finally { await page.close(); }
});

test('the workbench exposes virtual input, modal context, remapping and an exportable trace', async () => {
  const page = await browser.newPage({ viewport: { width: 1220, height: 950 } });
  try {
    await page.goto(`${origin}/examples/index.html`);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.getByRole('link', { name: 'Focus test area' }).click();
    await page.getByRole('button', { name: 'Move right' }).click();
    assert.match(await page.locator(':focus').ariaSnapshot(), /Chapter 2/u);
    await page.getByRole('button', { name: 'Activate', exact: true }).click();
    assert.equal(await page.locator('article h2').textContent(), 'Chapter 2');
    const direction = page.getByRole('button', { name: 'Move left' });
    await direction.hover();
    await page.mouse.down();
    await page.waitForFunction(() => document.querySelector('#events').textContent.includes('navigate leftrepeat'));
    await page.mouse.up();
    assert.match(await page.locator('#events').textContent(), /navigate leftreleaseVirtual gamepad/u);
    await page.getByRole('button', { name: 'Reading settings' }).click();
    await page.getByRole('button', { name: 'Simulate B' }).click();
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.match(await page.locator('#events').textContent(), /backpressVirtual gamepadsettings1\.00Consumed/u);

    await page.getByText('Analog scroll test', { exact: true }).click();
    await page.getByRole('button', { name: 'Scroll down', exact: true }).click();
    assert.ok(await page.locator('#scroll-sample').evaluate(element => element.scrollTop) > 0);
    assert.match(await page.locator('#events').textContent(), /scroll downpressVirtual gamepaddefault0\.70Consumed/u);

    await page.getByLabel('Bookmark key').selectOption('k');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.getByRole('link', { name: 'Focus test area' }).click();
    await page.keyboard.press('k');
    assert.equal(await page.getByRole('button', { name: 'Bookmark' }).getAttribute('aria-pressed'), 'true');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON' }).click();
    const download = await downloading;
    const trace = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.ok(trace.some(event => event.action === 'bookmark' && event.consumed));
    assert.ok(trace.some(event => event.action === 'scroll' && event.value === 0.7 && event.consumed));
    assert.ok(trace.some(event => event.source === 'Virtual gamepad' && event.phase === 'release'));
    assert.ok(trace.every(event => !('control' in event) && !('controllerId' in event)));
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    assert.equal(await page.locator('#empty-events').isVisible(), true);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.getByRole('link', { name: 'Focus test area' }).click();
    await page.keyboard.press('k');
    assert.equal(await page.getByRole('button', { name: 'Bookmark' }).getAttribute('aria-pressed'), 'true');
    await page.setViewportSize({ width: 375, height: 812 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally { await page.close(); }
});

test('editing, IME, modifiers and unconsumed keys preserve native defaults; disposal removes listeners', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/examples/index.html`);
    const result = await page.evaluate(async () => {
      const { createBrowserInput } = await import('/dist/browser.js');
      const root = document.createElement('section');
      root.innerHTML = `<div tabindex="0" id="target">Target</div><textarea>abc</textarea>
        <div contenteditable tabindex="0">edit</div><div role="slider" tabindex="0"></div>`;
      document.body.append(root);
      const actions = [];
      const input = createBrowserInput({ root, gamepad: false });
      input.pushContext('default', event => { actions.push(event.phase); return event.phase === 'press'; });
      const target = root.querySelector('#target');
      const key = (node, init = {}) => {
        const props = { bubbles: true, cancelable: true, composed: true, key: 'ArrowRight', code: 'ArrowRight', ...init };
        const event = new KeyboardEvent('keydown', props);
        node.dispatchEvent(event);
        node.dispatchEvent(new KeyboardEvent('keyup', props));
        return event.defaultPrevented;
      };
      const protectedKeys = [key(root.querySelector('textarea')), key(root.querySelector('[contenteditable]')),
        key(root.querySelector('[role="slider"]')), key(target, { isComposing: true }),
        key(target, { key: 'Tab' }), key(target, { ctrlKey: true }), key(target, { shiftKey: true }),
        key(target, { key: 'PageDown' }), key(target, { key: 'ContextMenu' }), key(target, { key: 'Unmapped' })];
      const consume = key(target);
      const observed = actions.slice();
      input.dispose();
      return { protectedKeys, consume, observed, afterDispose: key(target) };
    });
    assert.deepEqual(result, { protectedKeys: Array(10).fill(false), consume: true,
      observed: ['press', 'release'], afterDispose: false });
    const note = page.getByRole('textbox', { name: 'Reading note' });
    await note.fill('ac');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('b');
    assert.equal(await note.inputValue(), 'abc');
  } finally { await page.close(); }
});

test('pointer and touch modality preserve ordinary control activation', async () => {
  const page = await browser.newPage({ hasTouch: true });
  try {
    await page.goto(`${origin}/examples/index.html`);
    const bookmark = page.getByRole('button', { name: 'Bookmark' });
    await bookmark.tap();
    assert.equal(await bookmark.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#source').textContent(), 'touch');
    await bookmark.click();
    assert.equal(await bookmark.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#source').textContent(), 'pointer');
  } finally { await page.close(); }
});

const hapticsDist = process.env.CVIT_TEST_HAPTICS_DIST;
test('the optional demo can pass a gamepad outcome to an independent Haptics build', {
  skip: !hapticsDist && 'Provide CVIT_TEST_HAPTICS_DIST to run the local cross-package check',
}, async () => {
  const page = await browser.newPage();
  try {
    await page.route('**/examples/optional/haptics/**', async route => {
      const path = new URL(route.request().url()).pathname.replace('/examples/optional/haptics/', '');
      if (!/^(?:[a-z]+\/)*[\w-]+\.js$/u.test(path)) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: await readFile(join(hapticsDist, path)) });
    });
    await page.addInitScript(() => {
      window.played = [];
      const buttons = Array.from({ length: 16 }, () => ({ value: 0, pressed: false }));
      const pad = { connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons,
        vibrationActuator: { effects: ['dual-rumble'], playEffect(effect) { window.played.push(effect); return Promise.resolve('complete'); } } };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
      window.pressButton = (index, pressed) => { buttons[index] = { pressed, value: Number(pressed) }; };
    });
    await page.goto(`${origin}/examples/index.html?haptics=1`);
    await page.getByRole('button', { name: 'Enable haptics' }).click();
    await page.getByRole('button', { name: 'Disable haptics' }).waitFor();
    await page.getByRole('button', { name: 'Chapter 2' }).focus();
    await page.evaluate(() => window.pressButton(0, true));
    await page.getByRole('heading', { name: 'Chapter 2' }).waitFor();
    await page.evaluate(() => window.pressButton(0, false));
    await page.waitForFunction(() => window.played.length > 0);
    assert.deepEqual(await page.evaluate(() => window.played), ['dual-rumble']);
  } finally { await page.close(); }
});

test('mock dictation cancels and confirms explicitly, without microphone or external requests', async () => {
  const page = await browser.newPage();
  const external = [];
  try {
    await page.route('**/*', route => {
      if (route.request().url().startsWith(`${origin}/`)) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value() { throw Error('Unexpected microphone request'); } });
    });
    await page.goto(`${origin}/examples/index.html`);
    const start = page.getByRole('button', { name: 'Simulate dictation' });
    const textbox = page.getByRole('textbox', { name: 'Reading note' });
    await start.click();
    await page.getByRole('button', { name: 'Cancel dictation' }).click();
    assert.equal(await textbox.inputValue(), '');
    await start.click();
    await page.getByText(/Mock result/u).waitFor();
    assert.equal(await textbox.inputValue(), '');
    await page.getByRole('button', { name: 'Insert text' }).click();
    assert.equal(await textbox.inputValue(), 'A small note about this chapter.');
    assert.deepEqual(external, []);
  } finally { await page.close(); }
});

test('dictation gives Cancel focus while recording and restores Start after cancellation', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/examples/index.html`);
    const start = page.getByRole('button', { name: 'Simulate dictation' });
    const cancel = page.getByRole('button', { name: 'Cancel dictation' });
    const note = page.getByRole('textbox', { name: 'Reading note' });
    await note.fill('Keep my note');
    await start.focus();
    await page.keyboard.press('Enter');
    assert.equal(await cancel.evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#preview').textContent(), 'Dictation canceled.');
    assert.equal(await start.evaluate(node => node === document.activeElement), true);

    const activate = page.getByRole('button', { name: 'Activate', exact: true });
    await activate.click();
    await page.getByText(/Mock result/u).waitFor();
    assert.equal(await cancel.evaluate(node => node === document.activeElement), true);
    await activate.click();
    assert.equal(await page.locator('#preview').textContent(), 'Dictation canceled.');
    assert.equal(await start.evaluate(node => node === document.activeElement), true);
    assert.equal(await note.inputValue(), 'Keep my note');
    assert.equal(await page.getByRole('button', { name: 'Insert text' }).isDisabled(), true);
  } finally { await page.close(); }
});

test('directional input reaches the analog slider and both scroll buttons without losing focus', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(`${origin}/examples/index.html`);
    await page.getByText('Analog scroll test', { exact: true }).click();
    const sample = page.locator('#scroll-sample');
    const magnitude = page.getByRole('slider');
    const scrollUp = page.getByRole('button', { name: 'Scroll up', exact: true });
    const scrollDown = page.getByRole('button', { name: 'Scroll down', exact: true });
    const down = page.getByRole('button', { name: 'Move down', exact: true });
    await sample.focus();
    await down.click();
    assert.equal(await magnitude.evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('ArrowRight');
    await page.getByRole('button', { name: 'Move right', exact: true }).click();
    assert.equal(await magnitude.inputValue(), '0.8');
    await down.click();
    assert.equal(await scrollUp.evaluate(node => node === document.activeElement), true);
    await down.click();
    assert.equal(await scrollDown.evaluate(node => node === document.activeElement), true);

    const activate = page.getByRole('button', { name: 'Activate', exact: true });
    await activate.click();
    const position = await sample.evaluate(node => node.scrollTop);
    assert.ok(position > 0);
    assert.equal(await scrollDown.evaluate(node => node === document.activeElement), true);
    await page.getByRole('button', { name: 'Move up', exact: true }).click();
    await page.keyboard.press('Enter');
    assert.ok(await sample.evaluate(node => node.scrollTop) < position);
    assert.equal(await scrollUp.evaluate(node => node === document.activeElement), true);
  } finally { await page.close(); }
});

test('browser gamepad actions move scoped focus, activate once and keep a hidden or inert target out', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/examples/index.html`);
    const result = await page.evaluate(async () => {
      const { createBrowserInput } = await import('/dist/browser.js');
      const { createDomNavigation } = await import('/dist/dom.js');
      const root = document.createElement('main');
      root.innerHTML = `<div style="display:flex;gap:15px"><button id="start">Start</button>
        <button hidden>Hidden</button><div inert><button>Inert</button></div>
        <button disabled>Disabled</button><button id="end">End</button></div>
        <dialog><div style="display:flex"><button id="inside">Inside</button><button id="inside2">Two</button></div></dialog>`;
      document.body.append(root);
      const buttons = Array.from({ length: 16 }, () => ({ value: 0, pressed: false }));
      const gamepad = { connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
      const frames = new Map();
      let frame = 0;
      let now = 0;
      const gamepadWindow = Object.assign(new EventTarget(), { document, navigator: { getGamepads: () => [gamepad] },
        performance: { now: () => now }, requestAnimationFrame(callback) { frames.set(++frame, callback); return frame; },
        cancelAnimationFrame(id) { frames.delete(id); } });
      function tick(button, pressed, delta = 16) {
        buttons[button] = { pressed, value: Number(pressed) };
        now += delta;
        for (const [id, run] of [...frames]) { frames.delete(id); run(now); }
      }
      const input = createBrowserInput({ root, keyboard: false, pointer: false, gamepad: { window: gamepadWindow } });
      const navigation = createDomNavigation({ root });
      const end = root.querySelector('#end');
      const dialog = root.querySelector('dialog');
      let activations = 0;
      end.addEventListener('click', () => { activations++; });
      input.pushContext('default', event => navigation.handle(event));
      root.querySelector('#start').focus();
      tick(15, true);
      const focus = document.activeElement.id;
      tick(15, false); tick(0, true); tick(0, true, 500); tick(0, false);
      navigation.openModal(dialog);
      const leave = input.pushContext('default', event => navigation.handle(event), { priority: 3, exclusive: true });
      tick(15, true); const inside = document.activeElement.id;
      tick(15, false); tick(15, true); const contained = dialog.contains(document.activeElement);
      tick(15, false); tick(1, true); const closed = !dialog.open;
      leave();
      const restored = document.activeElement.id;
      input.dispose(); navigation.dispose(); root.remove();
      return { focus, activations, inside, contained, closed, restored, pending: frames.size };
    });
    assert.deepEqual(result, { focus: 'end', activations: 1, inside: 'inside2', contained: true,
      closed: true, restored: 'end', pending: 0 });
  } finally { await page.close(); }
});
