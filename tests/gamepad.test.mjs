import assert from 'node:assert/strict';
import test from 'node:test';
import { createInput, defaultMapping } from '@cvit/input';
import { createGamepadAdapter } from '@cvit/input/browser';

function browser() {
  const win = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { hidden: false }) });
  const frames = new Map();
  const pads = [];
  let now = 0;
  let requested = 0;
  let readings = 0;
  Object.assign(win, {
    navigator: { getGamepads() { readings++; return Array.from(pads); } },
    performance: { now: () => now },
    requestAnimationFrame(callback) { frames.set(++requested, callback); return requested; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  return {
    win, pads,
    get readings() { return readings; },
    get polling() { return frames.size; },
    tick(delta = 16) {
      now += delta;
      for (const [id, handler] of [...frames]) { frames.delete(id); handler(now); }
    },
    notify(type, pad) { win.dispatchEvent(Object.assign(new Event(type), { gamepad: pad })); },
    hide(hidden) { win.document.hidden = hidden; win.document.dispatchEvent(new Event('visibilitychange')); },
  };
}

function pad(index, mapping = 'standard') {
  const buttons = Array.from({ length: 16 }, () => ({ value: 0, pressed: false }));
  return { index, mapping, connected: true, axes: [0, 0, 0, 0], buttons,
    button(number, active = true) { buttons[number] = { value: Number(active), pressed: active }; } };
}

function setup(env, mapping = defaultMapping, options = {}) {
  const adapter = createGamepadAdapter({ window: env.win, ...options });
  const input = createInput({ mapping, adapters: [adapter] });
  const events = [];
  input.pushContext('default', event => { events.push(event); return true; });
  return { adapter, input, events };
}

test('idle and unsupported controllers do not poll; a pre-connected held control requires neutral', () => {
  const env = browser();
  const unsupported = pad(2, '');
  env.pads[2] = unsupported;
  const idle = setup(env);
  assert.deepEqual(idle.adapter.getCapabilities(), { available: true, controllers: [] });
  assert.equal(env.polling, 0);
  const reads = env.readings;
  env.tick(1000);
  assert.equal(env.readings, reads);
  idle.input.dispose();

  const first = pad(0);
  first.button(0);
  env.pads[0] = first;
  const live = setup(env);
  assert.equal(env.polling, 1);
  env.tick(1000);
  assert.equal(live.events.length, 0);
  first.button(0, false); env.tick();
  first.button(0); env.tick();
  assert.deepEqual(live.events.map(event => [event.action, event.phase]), [['activate', 'press']]);
  assert.deepEqual(live.adapter.getCapabilities().controllers, [live.events[0].source]);
  live.input.dispose();
  assert.equal(env.polling, 0);
  assert.deepEqual(live.adapter.getCapabilities(), { available: false, controllers: [] });
});

test('active controller, simultaneous directional signals, index reuse and disconnect safety', () => {
  const env = browser();
  const a = env.pads[0] = pad(0);
  const b = env.pads[1] = pad(1);
  const { input, adapter, events } = setup(env);
  a.button(15); a.axes[0] = 1;
  b.button(0);
  env.tick();
  assert.deepEqual(events.map(event => event.action), ['navigate']);
  const old = events[0].source;
  assert.equal(adapter.getControllerIndex(old), 0);
  a.button(15, false); a.axes[0] = 0; b.button(0, false); env.tick();
  b.button(0); env.tick();
  assert.equal(adapter.getControllerIndex(events.at(-1).source), 1);

  env.notify('gamepaddisconnected', a);
  assert.equal(adapter.getControllerIndex(old), undefined);
  const reused = env.pads[0] = pad(0);
  reused.button(0);
  env.notify('gamepadconnected', reused);
  const count = events.length;
  env.tick(1000);
  assert.equal(events.length, count);
  b.button(0, false); reused.button(0, false); env.tick();
  reused.button(0); env.tick();
  assert.equal(adapter.getControllerIndex(events.at(-1).source), 0);
  assert.notEqual(events.at(-1).source.controllerId, old.controllerId);
  env.pads.length = 0;
  env.notify('gamepaddisconnected', reused);
  env.notify('gamepaddisconnected', b);
  assert.equal(env.polling, 0);
  input.dispose();
});

test('route transition fences the remaining actions in a frame, and held controls cannot resume from a hidden tab', () => {
  const env = browser();
  const device = env.pads[0] = pad(0);
  const { input, events, adapter } = setup(env);
  const afterRoute = [];
  input.pushContext('default', event => {
    if (event.action === 'navigate' && event.phase === 'press') {
      input.pushContext('default', next => { afterRoute.push(next); return true; }, { exclusive: true, priority: 3 });
    }
  }, { priority: 1 });
  device.button(15); device.button(0); env.tick();
  assert.deepEqual(events, []);
  env.tick(1000);
  assert.deepEqual(afterRoute, []);
  device.button(15, false); device.button(0, false); env.tick();
  device.button(0); env.tick();
  assert.equal(afterRoute.length, 1);
  const before = afterRoute[0].source;
  env.hide(true);
  assert.equal(adapter.getControllerIndex(before), undefined);
  assert.equal(env.polling, 0);
  env.tick(1000);
  env.hide(false);
  env.tick(1000);
  assert.equal(afterRoute.length, 1);
  device.button(0, false); env.tick();
  device.button(0); env.tick();
  assert.equal(afterRoute.length, 2);
  assert.notEqual(afterRoute[1].source.controllerId, before.controllerId);
});

test('custom mapping may expose remote-like controllers and analog release', () => {
  const env = browser();
  const controller = env.pads[0] = pad(0, '');
  const mapping = { version: 1, bindings: [{ context: 'default', action: 'seek', control: 'slider', repeat: true }] };
  const { events } = setup(env, mapping, { mappings: [{ supports: gamepad => gamepad.mapping === '',
    sample: gamepad => gamepad.axes[0] > 0 ? [['slider', gamepad.axes[0]]] : [] }] });
  controller.axes[0] = 0.8; env.tick();
  controller.axes[0] = 0.6; env.tick(380);
  controller.axes[0] = 0; env.tick();
  assert.deepEqual(events.map(event => [event.action, event.phase, event.value]),
    [['seek', 'press', 0.8], ['seek', 'repeat', 0.6], ['seek', 'release', 0]]);
});
