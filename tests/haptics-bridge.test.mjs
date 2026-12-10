import assert from 'node:assert/strict';
import test from 'node:test';
import { createFeedbackBridge } from '../examples/haptics-bridge.mjs';

test('optional Haptics feedback carries the original token through slot reuse', async () => {
  const original = { kind: 'gamepad', controllerId: 'haptics:a' };
  const replacement = { kind: 'gamepad', controllerId: 'haptics:b' };
  const source = { kind: 'gamepad', controllerId: 'input:a' };
  let target = original;
  let available = true;
  const requested = [];
  const feedback = createFeedbackBridge({ getControllerIndex: () => available ? 0 : undefined }, {
    getGamepadTarget(index) { assert.equal(index, 0); return target; },
    async play(effect, { source }) { requested.push([effect, source]); },
  });
  const play = feedback({ phase: 'press', source });
  target = replacement;
  available = false;
  await play('success');
  assert.deepEqual(requested, [['success', original]]);
  assert.equal(feedback({ phase: 'press', source }), undefined);
  assert.equal(feedback({ phase: 'repeat', source }), undefined);
});
