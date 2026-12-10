import assert from 'node:assert/strict';
import test from 'node:test';
import { createDigitalControl, createInput, defaultMapping, parseMapping } from '@cvit/input';

const source = { kind: 'keyboard' };
const sample = (phase, control = 'key:k', extra = {}) => ({ source, control, phase, time: 0, ...extra });
const mapping = parseMapping({ version: 1, bindings: [
  { context: 'default', control: 'key:k', action: 'bookmark', repeat: true },
  { context: 'dialog', control: 'key:k', action: 'confirm' },
] }, { actions: ['bookmark', 'confirm'], contexts: ['dialog'] });

test('versioned remapping survives JSON, validates registered names, and rejects ambiguity', () => {
  assert.deepEqual(parseMapping(JSON.parse(JSON.stringify(mapping)), {
    actions: ['bookmark', 'confirm'], contexts: ['dialog'],
  }), mapping);
  assert.deepEqual(parseMapping(JSON.parse(JSON.stringify(defaultMapping))), defaultMapping);
  assert.throws(() => parseMapping(mapping), /Invalid input binding/);
  assert.throws(() => parseMapping({ version: 2, bindings: [] }), /version 1/);
  assert.throws(() => parseMapping({ version: 1, bindings: [mapping.bindings[0], mapping.bindings[0]] },
    { actions: ['bookmark'] }), /Duplicate/);
  assert.throws(() => parseMapping({ version: 1, bindings: [{ context: 'default', control: 'key:a', action: 'navigate' }] }), /Invalid/);
});

test('dispatch is ordered by priority then recency, and only explicit consumption returns true', () => {
  const events = [];
  const input = createInput({ mapping });
  input.pushContext('default', event => { events.push(['base', event]); return true; });
  input.pushContext('dialog', event => { events.push(['older', event]); }, { priority: 2 });
  input.pushContext('dialog', event => { events.push(['recent', event]); }, { priority: 2 });
  assert.equal(input.emit(sample('press', 'key:k', { value: 0.7 })), true);
  assert.equal(input.emit(sample('press')), false, 'duplicate physical press');
  assert.equal(input.emit(sample('repeat')), true);
  assert.equal(input.emit(sample('release')), true);
  assert.deepEqual(events.map(([owner, event]) => [owner, event.action, event.phase]), [
    ['recent', 'confirm', 'press'], ['older', 'confirm', 'press'], ['base', 'bookmark', 'press'],
    ['base', 'bookmark', 'repeat'], ['recent', 'confirm', 'release'], ['older', 'confirm', 'release'],
    ['base', 'bookmark', 'release'],
  ]);
  assert.equal(events[0][1].value, 0.7);
  const leave = input.pushContext('dialog', () => false, { priority: 8, exclusive: true });
  assert.equal(input.emit(sample('press')), false);
  assert.equal(events.length, 7);
  leave();
  input.emit(sample('release'));
  assert.equal(input.emit(sample('press')), true);
});

test('route changes and mapping changes fence held inputs and the rest of the same adapter batch', () => {
  let host;
  const seen = [];
  const input = createInput({ mapping, adapters: [{ start(value) { host = value; return () => {}; } }] });
  input.pushContext('default', event => { seen.push(event.phase); return true; });
  const before = host.revision;
  assert.equal(host.emit(sample('press'), before), true);
  input.resetHeld();
  assert.equal(host.emit(sample('press', 'key:other'), before), false);
  assert.equal(host.emit(sample('repeat')), false);
  assert.equal(host.emit(sample('release')), false);
  assert.equal(host.emit(sample('press')), true);
  input.setMapping(mapping);
  assert.equal(host.emit(sample('release')), false);
  assert.equal(host.emit(sample('press')), true);
  assert.deepEqual(seen, ['press', 'press', 'press']);
});

test('normalized controls require neutral and apply hysteresis and bounded repeat', () => {
  const control = createDigitalControl({ engage: 0.6, release: 0.4, delayMs: 20, intervalMs: 10 });
  assert.deepEqual([[1, 0], [0.5, 2], [0.3, 3], [0.55, 5], [0.65, 6], [0.45, 20],
    [0.52, 26], [0.5, 100], [0.5, 101], [0.39, 102], [0.6, 104]]
    .map(([value, time]) => control.update(value, time)),
  [undefined, undefined, undefined, undefined, 'press', undefined, 'repeat', 'repeat', undefined, 'release', 'press']);
});

test('independent owners release adapters and partial startup rolls back in reverse order', () => {
  const stopped = [];
  const adapter = n => ({ start() { return () => stopped.push(n); } });
  assert.throws(() => createInput({ adapters: [adapter(1), adapter(2), { start() { throw Error('setup'); } }] }), /setup/);
  assert.deepEqual(stopped, [2, 1]);
  const first = createInput({ adapters: [adapter(3)] });
  const second = createInput({ adapters: [adapter(4)] });
  first.dispose();
  first.dispose();
  assert.equal(first.emit(sample('press')), false);
  assert.deepEqual(stopped, [2, 1, 3]);
  second.dispose();
  assert.deepEqual(stopped, [2, 1, 3, 4]);
});
