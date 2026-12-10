import { createDigitalControl } from '../core/control.js';
import type { ControlOptions } from '../core/control.js';
import type { AdapterHost, InputSample, InputSource } from '../core/types.js';

const directions = ['up', 'down', 'left', 'right'] as const;
const standardButtons = [[0, 'a'], [1, 'b'], [2, 'x'], [3, 'y'], [4, 'lb'], [5, 'rb'],
  [6, 'lt'], [7, 'rt'], [8, 'select'], [9, 'start'], [10, 'ls'], [11, 'rs']] as const;

export type GamepadSource = Extract<InputSource, { kind: 'gamepad' }>;
export interface GamepadCapabilities {
  readonly available: boolean;
  readonly controllers: readonly GamepadSource[];
}
export interface GamepadMapping {
  /** Return logical controls and magnitudes in 0..1. Omit untouched controls or return zero. */
  sample(gamepad: Gamepad): Iterable<readonly [control: string, value: number]>;
  supports(gamepad: Gamepad): boolean;
}

function magnitude(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) : 0;
}

function stick(x: number, y: number): readonly [number, number, number, number] {
  return Math.abs(x) >= Math.abs(y) ? [0, 0, -x, x] : [-y, y, 0, 0];
}

export const standardGamepadMapping: GamepadMapping = {
  supports: pad => pad.mapping === 'standard',
  *sample(pad) {
    const value = (index: number) => pad.buttons[index]?.pressed ? 1 : magnitude(pad.buttons[index]?.value);
    const dpad = [12, 13, 14, 15].map(value);
    const left = dpad.some(item => item >= 0.5) ? dpad : stick(pad.axes[0] || 0, pad.axes[1] || 0);
    const right = stick(pad.axes[2] || 0, pad.axes[3] || 0);
    for (const [index, direction] of directions.entries()) {
      yield [`pad:direction:${direction}`, magnitude(left[index])];
      yield [`pad:right:${direction}`, magnitude(right[index])];
    }
    for (const [index, name] of standardButtons) yield [`pad:${name}`, value(index)];
  },
};

export interface GamepadOptions extends ControlOptions {
  readonly window?: Window;
  /** Checked in order. The default recognizes only the browser's standard mapping. */
  readonly mappings?: readonly GamepadMapping[];
}

interface Session {
  index: number;
  source: GamepadSource;
  controls: Map<string, ReturnType<typeof createDigitalControl>>;
  down: Set<string>;
  mapping: GamepadMapping;
  sampled: boolean;
}

let nextAdapter = 0;

export function createGamepadAdapter({ window: suppliedWindow, mappings = [standardGamepadMapping], ...controlOptions }: GamepadOptions = {}) {
  createDigitalControl(controlOptions); // Validate before attaching browser listeners.
  const slots = new Map<number, Session>();
  const namespace = `cvit-input:${++nextAdapter}`;
  let nextSession = 0;
  let started = false;

  return {
    getCapabilities(): GamepadCapabilities {
      return { available: started, controllers: [...slots.values()].map(session => session.source) };
    },
    getControllerIndex(source: GamepadSource): number | undefined {
      return [...slots.values()].find(session => session.source.controllerId === source.controllerId)?.index;
    },
    start(host: AdapterHost) {
      if (started) throw new Error('Gamepad adapter already has an owner');
      const win = suppliedWindow ?? globalThis.window;
      if (!win || typeof win.navigator.getGamepads !== 'function') return () => {};
      started = true;
      let active: Session | undefined;
      let frame: number | undefined;
      let paused = win.document.hidden;
      let disposed = false;
      const disconnected = new Set<number>();

      function forget(index: number) {
        const session = slots.get(index);
        if (!session) return;
        slots.delete(index);
        if (active === session) active = undefined;
        host.forgetSource(session.source);
      }

      function reconcile() {
        let connected: (Gamepad | null)[];
        try { connected = Array.from(win.navigator.getGamepads()); }
        catch { connected = []; }
        const entries = new Map<number, { pad: Gamepad; session: Session }>();
        const present = new Set<number>();
        for (const pad of connected) {
          if (!pad?.connected) continue;
          present.add(pad.index);
          if (disconnected.has(pad.index)) continue;
          const mapping = mappings.find(candidate => candidate.supports(pad));
          if (!mapping) continue;
          let session = slots.get(pad.index);
          if (session?.mapping !== mapping) {
            forget(pad.index);
            session = { index: pad.index, source: { kind: 'gamepad', controllerId: `${namespace}:${++nextSession}` },
              controls: new Map(), down: new Set(), mapping, sampled: false };
            slots.set(pad.index, session);
          }
          entries.set(pad.index, { pad, session });
        }
        for (const index of slots.keys()) if (!entries.has(index)) forget(index);
        for (const index of disconnected) if (!present.has(index)) disconnected.delete(index);
        return [...entries.values()].sort((a, b) => a.pad.index - b.pad.index);
      }

      function scan(time: number) {
        const revision = host.revision;
        const entries = reconcile();
        const events: { session: Session; sample: InputSample }[] = [];
        for (const { pad, session } of entries) {
          const values = new Map(session.mapping.sample(pad));
          function sampleControl(control: string, state: ReturnType<typeof createDigitalControl>, value: number) {
            const phase = state.update(value, time);
            if (!phase) return;
            if (phase === 'press') session.down.add(control);
            else if (phase === 'release') session.down.delete(control);
            events.push({ session, sample: { control, phase, source: session.source, time, value } });
          }
          for (const [control, state] of session.controls) {
            if (values.has(control)) continue;
            sampleControl(control, state, 0);
            session.controls.delete(control);
          }
          for (const [control, raw] of values) {
            let state = session.controls.get(control);
            if (!state) {
              state = createDigitalControl(controlOptions);
              // An omitted control in an earlier sample was neutral.
              if (session.sampled) state.update(0, time);
              session.controls.set(control, state);
            }
            sampleControl(control, state, magnitude(raw));
          }
          session.sampled = true;
        }
        // Keep the active pad until it is idle. A new press on another pad can then take ownership.
        const next = events.find(event => event.sample.phase === 'press')?.session;
        const owner = active;
        for (const { session, sample } of events) {
          if (paused || disposed || slots.get(session.index) !== session) break;
          if (session === owner) host.emit(sample, revision);
        }
        if (next && next !== owner && !owner?.down.size && !paused && !disposed) {
          if (owner) host.forgetSource(owner.source);
          active = next;
          for (const { session, sample } of events) {
            if (paused || disposed || slots.get(session.index) !== session) break;
            if (session === active && sample.phase === 'press') host.emit(sample, revision);
          }
        }
      }

      function schedule() {
        if (paused || disposed || frame !== undefined || slots.size === 0) return;
        frame = win.requestAnimationFrame(time => {
          frame = undefined;
          try { scan(time); } finally { schedule(); }
        });
      }

      function pause() {
        paused = true;
        if (frame !== undefined) win.cancelAnimationFrame(frame);
        frame = undefined;
        for (const index of slots.keys()) forget(index);
      }

      function wake() {
        if (disposed || win.document.hidden) return;
        paused = false;
        scan(win.performance.now());
        schedule();
      }

      const listeners = new AbortController();
      const { signal } = listeners;
      win.addEventListener('gamepadconnected', event => {
        disconnected.delete(event.gamepad.index);
        forget(event.gamepad.index);
        if (!paused) wake();
      }, { signal });
      win.addEventListener('gamepaddisconnected', event => {
        disconnected.add(event.gamepad.index);
        forget(event.gamepad.index);
        if (slots.size === 0 && frame !== undefined) {
          win.cancelAnimationFrame(frame);
          frame = undefined;
        }
      }, { signal });
      win.document.addEventListener('visibilitychange', () => win.document.hidden ? pause() : wake(), { signal });
      win.addEventListener('blur', pause, { signal });
      win.addEventListener('focus', wake, { signal });
      win.addEventListener('pagehide', pause, { signal });
      win.addEventListener('pageshow', wake, { signal });
      try { wake(); } catch (error) { stop(); throw error; }
      function stop() {
        disposed = true;
        started = false;
        listeners.abort();
        pause();
      }
      return stop;
    },
  };
}
