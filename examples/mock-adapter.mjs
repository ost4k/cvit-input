import { createInput } from '../dist/index.js';

// This mock feeds the same control names as the browser gamepad adapter.
const mock = {
  host: undefined,
  start(host) {
    this.host = host;
    return () => { this.host = undefined; };
  },
};

const input = createInput({ adapters: [mock] });
input.pushContext('default', event => {
  console.log(event.action, event.phase, event.direction, event.source.kind);
  return true;
});

const source = { kind: 'gamepad', controllerId: 'local-demo-session' };
mock.host.emit({ source, control: 'pad:direction:right', phase: 'press', time: 100, value: 1 });
mock.host.emit({ source, control: 'pad:direction:right', phase: 'release', time: 150, value: 0 });
input.dispose();
