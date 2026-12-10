import { chromium } from 'playwright';
import { serveDemo } from './serve-demo.mjs';

const server = await serveDemo();
let browser;
try {
  browser = await chromium.launch({ headless: false, executablePath: process.argv[2] });
  const page = await browser.newPage();
  const url = `${server.origin}/physical-check`;
  await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
    <html lang="en"><meta charset="utf-8"><title>Cvit Input gamepad check</title>
    <style>main{font:1.2rem system-ui;margin:3rem}:focus{outline:.25rem solid #174b91}</style>
    <main><h1>Check your gamepad in Cvit Input</h1>
    <p>With this window active, press and release A once so Chrome can detect the controller.</p>
    <p>Then press D-pad Right to focus the second button. Press A to activate it.</p>
    <button id="first">First button</button> <button id="second">Second button</button>
    <p id="status" role="status">Waiting for gamepad input</p></main>` }));
  await page.goto(url);
  await page.evaluate(async () => {
    const { createBrowserInput } = await import('/dist/browser.js');
    const { createDomNavigation } = await import('/dist/dom.js');
    const root = document.querySelector('main');
    const status = document.querySelector('#status');
    const second = document.querySelector('#second');
    const input = createBrowserInput({ root, keyboard: false, pointer: false });
    const nav = createDomNavigation({ root });
    let moved = false;
    let controller;
    document.querySelector('#first').focus();
    input.pushContext('default', event => {
      if (event.phase !== 'press' || event.source.kind !== 'gamepad') return false;
      const consumed = nav.handle(event);
      if (event.action === 'navigate' && event.direction === 'right' && consumed && document.activeElement === second) {
        controller = event.source.controllerId;
        moved = true;
        status.textContent = 'Focus moved. Press A now.';
      }
      if (event.action === 'activate' && consumed && moved && event.source.controllerId === controller && document.activeElement === second) {
        const index = input.getControllerIndex(event.source);
        if (navigator.getGamepads()[index]?.mapping !== 'standard') return false;
        status.textContent = 'Passed. Gamepad moved focus and activated the focused button.';
        status.dataset.passed = 'true';
      }
      return consumed;
    });
  });
  await page.bringToFront();
  console.log(`Waiting up to 5 minutes for physical gamepad input in Chrome ${browser.version()}.`);
  await page.locator('[data-passed="true"]').waitFor({ timeout: 300000 });
  console.log(`PASS: standard gamepad moved DOM focus right and activated the focused button in Chrome ${browser.version()}.`);
} finally {
  await browser?.close();
  await server.close();
}
