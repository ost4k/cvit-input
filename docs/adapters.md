# Writing an input adapter

Use the explicit adapter API when the browser entry point does not cover a source or when you need deterministic tests. An adapter translates input into stable control names. The application maps those controls to actions.

```ts
import { createInput } from '@cvit/input';
import type { AdapterHost, InputAdapter, InputSample } from '@cvit/input';

export function createMockAdapter() {
  let host: AdapterHost | undefined;
  const adapter: InputAdapter = {
    start(next) {
      if (host) throw new Error('The adapter already has an owner');
      host = next;
      return () => { host = undefined; };
    },
  };
  return { adapter, send: (sample: InputSample) => host?.emit(sample) ?? false };
}

const mock = createMockAdapter();
const input = createInput({ adapters: [mock.adapter] });
input.pushContext('default', event => {
  if (event.action !== 'activate' || event.phase !== 'press') return false;
  console.log('Activate');
  return true;
});
const source = { kind: 'gamepad', controllerId: 'test-session' } as const;
mock.send({ source, control: 'pad:a', phase: 'press', time: 100, value: 1 });
mock.send({ source, control: 'pad:a', phase: 'release', time: 150, value: 0 });
input.dispose();
```

## Lifecycle checklist

- Register listeners and start device work in `start`. Return a function that removes listeners, cancels pending work, and leaves the adapter inert. If `start` throws before returning, clean up resources it already acquired.
- Give controls stable names. Use monotonic timestamps in milliseconds. For a sampled analog control, use a consistent value range and document the meaning of direction and magnitude. The browser gamepad adapter uses `[0, 1]` per directional control.
- For a sampled batch, capture `host.revision` before reading it. Pass that revision to each `host.emit(sample, revision)` call so later samples cannot enter a newly installed context.
- When input becomes unavailable, use `cancelControl` for an individual control or `forgetSource` for a whole source. Wait for neutral before accepting a held control from a resumed or reconnected source.
- If you forward native events, honor `host.emit` synchronously. Call `preventDefault()` only for an action that was consumed. Preserve editing, IME, Tab, shortcuts and native activation.
- Use opaque identifiers scoped to the adapter session. Keep device attributes, raw input and telemetry out of application logs and network requests.

Test press, repeat, release, interruption, disposal, and reuse of a device slot. Include a route change during a sampled batch and a held control when a view resumes. For browser gamepads, most integrations can add a [device mapping](api.md#browser-devices) without writing a new adapter.
